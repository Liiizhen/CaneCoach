// Upload page contract: client-side validation rejects what the backend would
// reject anyway (format, 500 MB nginx cap) before any bytes move; a successful
// analysis lands its events in the store and hands off to the review page; the
// chosen analysis type travels with the request.
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { RecordUploadPage } from './RecordUploadPage';
import { useUploadStore } from '../../stores/uploadStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { uploadVideo } from '../../lib/placeholderService';

const navigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}));
vi.mock('../../lib/placeholderService', () => ({ uploadVideo: vi.fn() }));
vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn() }) }));
// The real FileUpload wraps react-dropzone; the page's own logic starts at
// onFileSelect/onReject, so the stub exposes exactly that seam.
vi.mock('../../components/ui/FileUpload', () => ({
  FileUpload: ({ onFileSelect, error }: any) => (
    <div>
      <button onClick={() => onFileSelect((globalThis as any).__testFile)}>pick file</button>
      {error && <p role="alert">{error}</p>}
    </div>
  ),
}));

const mp4 = (name: string, size = 1024) => {
  const f = new File(['x'], name, { type: 'video/mp4' });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

beforeAll(() => {
  // jsdom has no object URLs and never loads media: stub the URL factory and
  // make any <video> src assignment fail fast so videoDuration() resolves its
  // 30 s fallback instead of waiting for metadata that will never arrive.
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:test');
  globalThis.URL.revokeObjectURL = vi.fn();
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    configurable: true,
    set(this: HTMLMediaElement) { queueMicrotask(() => this.onerror?.(new Event('error') as any)); },
  });
});

function pick(file: File) {
  (globalThis as any).__testFile = file;
  return userEvent.setup().click(screen.getByRole('button', { name: 'pick file' }));
}

describe('RecordUploadPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUploadStore.getState().reset();
    useNotificationStore.setState({ notifications: [] });
  });

  it('rejects a non-video file without touching the network', async () => {
    render(<MemoryRouter><RecordUploadPage /></MemoryRouter>);
    await pick(new File(['x'], 'notes.pdf', { type: 'application/pdf' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid format/i);
    expect(uploadVideo).not.toHaveBeenCalled();
  });

  it('rejects a file over the 500 MB cap the server enforces', async () => {
    render(<MemoryRouter><RecordUploadPage /></MemoryRouter>);
    await pick(mp4('huge.mp4', 501 * 1024 * 1024));
    expect(await screen.findByRole('alert')).toHaveTextContent(/too large/i);
    expect(uploadVideo).not.toHaveBeenCalled();
  });

  it('uploads, stores the analysis result and moves to the review page', async () => {
    vi.mocked(uploadVideo).mockResolvedValue({
      events: [{ kind: 'width', cue: 'sweep a little wider', value: 20, confidence: 1, t_ms: 4700 }],
      video_url: '/api/videos/9?token=t', task_type: 'sweep', session_id: 9, count: 1,
    });
    render(<MemoryRouter><RecordUploadPage /></MemoryRouter>);
    await pick(mp4('clip.mp4'));
    await userEvent.setup().click(screen.getByRole('button', { name: /upload and analyze/i }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/trainee/analysis'));
    const s = useUploadStore.getState();
    expect(s.events).toHaveLength(1);
    expect(s.sessionId).toBe(9);
    expect(vi.mocked(uploadVideo).mock.calls[0][2]).toBe('sweep');
  });

  it('sends the hand task type when the hand analysis is selected', async () => {
    vi.mocked(uploadVideo).mockResolvedValue({ events: [], video_url: 'u', task_type: 'hand', session_id: 1, count: 0 });
    render(<MemoryRouter><RecordUploadPage /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: /hand/i }));
    await pick(mp4('grip.mp4'));
    await user.click(screen.getByRole('button', { name: /upload and analyze/i }));
    await waitFor(() => expect(uploadVideo).toHaveBeenCalled());
    expect(vi.mocked(uploadVideo).mock.calls[0][2]).toBe('hand');
  });

  it('surfaces a failed upload and stays on the page', async () => {
    vi.mocked(uploadVideo).mockRejectedValue(new Error('network'));
    render(<MemoryRouter><RecordUploadPage /></MemoryRouter>);
    await pick(mp4('clip.mp4'));
    await userEvent.setup().click(screen.getByRole('button', { name: /upload and analyze/i }));
    await waitFor(() => {
      const msgs = useNotificationStore.getState().notifications.map((n) => n.message);
      expect(msgs.join(' ')).toMatch(/upload failed/i);
    });
    expect(navigate).not.toHaveBeenCalled();
    expect(useUploadStore.getState().status).toBe('error');
  });
});
