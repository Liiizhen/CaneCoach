// Replay-timeline data rules: CV events become timeline annotations with the
// right tone and mm:ss stamp, supervisor notes merge in, and — the defect this
// page guards against by design — an archived session must never borrow the
// store's video or events from a DIFFERENT, more recent upload.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VideoReviewPage } from './VideoReviewPage';
import { useUploadStore } from '../../stores/uploadStore';
import { getSessionEvents, getSessionAnnotations } from '../../lib/placeholderService';

const navigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}));
vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn() }) }));
vi.mock('../../lib/placeholderService', () => ({
  getSessionEvents: vi.fn().mockResolvedValue({ events: [] }),
  getSessionAnnotations: vi.fn().mockResolvedValue({ annotations: [] }),
  getSession: vi.fn().mockResolvedValue({ task_type: 'sweep' }),
}));
// Capture what the page feeds the player instead of rendering a real <video>.
const reviewProps = vi.fn();
vi.mock('../../components/video/VideoReview', () => ({
  VideoReview: (props: any) => { reviewProps(props); return <div>player</div>; },
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/trainee/review/:sessionId" element={<VideoReviewPage />} />
        <Route path="/trainee/analysis" element={<VideoReviewPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('VideoReviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUploadStore.getState().reset();
    localStorage.setItem('auth-storage', JSON.stringify({ state: { token: 'tok' } }));
  });

  it('offers the recording flow when there is nothing to play', async () => {
    renderAt('/trainee/analysis');
    expect(await screen.findByText(/no video available/i)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /go to recording/i }));
    expect(navigate).toHaveBeenCalledWith('/trainee/record');
  });

  it('maps CV events to annotations: tone by kind, mm:ss stamp, sentence case', async () => {
    useUploadStore.getState().setResult(
      [
        { kind: 'width', cue: 'sweep a little wider', value: 20, confidence: 1, t_ms: 65_000 },
        { kind: 'speed', cue: 'slow down', value: 0.8, confidence: 1, t_ms: 4_000 },
      ],
      'blob:clip', 'sweep',
    );
    renderAt('/trainee/analysis');
    await waitFor(() => expect(reviewProps).toHaveBeenCalled());
    const anns = reviewProps.mock.calls.at(-1)![0].initialAnnotations;
    const width = anns.find((a: any) => a.text.startsWith('Sweep'));
    expect(width).toMatchObject({ type: 'warning', timestamp: '01:05', timestampSeconds: 65 });
    // tempo hints read as info, not as a correction
    expect(anns.find((a: any) => a.text === 'Slow down').type).toBe('info');
  });

  it('never lets an archived session borrow a different upload from the store', async () => {
    // store holds the LATEST upload (session 5) …
    useUploadStore.getState().setResult(
      [{ kind: 'width', cue: 'stale cue', value: 1, confidence: 1, t_ms: 1000 }],
      'blob:latest-upload', 'sweep',
    );
    useUploadStore.getState().setSessionId(5);
    // … but the page shows archived session 7
    vi.mocked(getSessionEvents).mockResolvedValue({
      events: [{ kind: 'step', cue: 'keep the cane opposite your stepping foot', value: 1, confidence: 1, t_ms: 2000 }],
    });
    renderAt('/trainee/review/7');
    await waitFor(() => {
      const p = reviewProps.mock.calls.at(-1)?.[0];
      expect(p?.initialAnnotations.some((a: any) => a.text.startsWith('Keep the cane'))).toBe(true);
    });
    const p = reviewProps.mock.calls.at(-1)![0];
    expect(p.videoSrc).toContain('/api/videos/7');       // archived stream, with auth token
    expect(p.videoSrc).toContain('token=tok');
    expect(p.videoSrc).not.toBe('blob:latest-upload');
    expect(p.initialAnnotations.some((a: any) => a.text.startsWith('Stale'))).toBe(false);
  });

  it('plays the store copy when the archived id IS the last upload', async () => {
    useUploadStore.getState().setResult(
      [{ kind: 'width', cue: 'sweep a little wider', value: 1, confidence: 1, t_ms: 1000 }],
      'blob:this-upload', 'sweep',
    );
    useUploadStore.getState().setSessionId(7);
    renderAt('/trainee/review/7');
    await waitFor(() => expect(reviewProps).toHaveBeenCalled());
    expect(reviewProps.mock.calls.at(-1)![0].videoSrc).toBe('blob:this-upload');
    expect(getSessionEvents).not.toHaveBeenCalled();     // no refetch of what we already hold
  });

  it('merges supervisor notes into the same timeline', async () => {
    vi.mocked(getSessionEvents).mockResolvedValue({ events: [] });
    vi.mocked(getSessionAnnotations).mockResolvedValue({
      annotations: [{ id: 3, t_ms: 12_000, text: 'Nice recovery here', author: 'Sup Ervisor', kind: 'positive' }],
    });
    renderAt('/trainee/review/7');
    await waitFor(() => {
      const anns = reviewProps.mock.calls.at(-1)?.[0]?.initialAnnotations ?? [];
      expect(anns.find((a: any) => a.text === 'Nice recovery here')).toMatchObject({
        coach: 'Sup Ervisor', timestamp: '00:12', type: 'positive',
      });
    });
  });
});
