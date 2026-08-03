// Regression test for the live-session routing defect (found 3 Aug): every
// supervisor entry point must send LIVE sessions to the watch page, never the
// replay page (which has no video until the stream ends).
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ReviewsPage } from './ReviewsPage';

vi.mock('../../lib/placeholderService', () => ({
  fetchAllReviews: vi.fn().mockResolvedValue([
    { id: 1, task_type: 'sweep', status: 'live', source: 'live',
      trainee_name: 'Alice', trainee_email: 'alice@test.com', started_at: '2026-08-03T10:00:00Z' },
    { id: 2, task_type: 'sweep', status: 'ended', source: 'upload',
      trainee_name: 'Bob', trainee_email: 'bob@test.com', started_at: '2026-08-03T09:00:00Z' },
  ]),
  deleteSession: vi.fn(),
}));
vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn() }) }));

describe('ReviewsPage live-session routing', () => {
  it('routes live sessions to the watch page and ended ones to review', async () => {
    render(<MemoryRouter><ReviewsPage /></MemoryRouter>);
    const rows = await screen.findAllByRole('link');
    const hrefs = rows.map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/supervisor/live/1');      // live -> watch
    expect(hrefs).toContain('/supervisor/review/2');    // ended -> replay
    expect(hrefs).not.toContain('/supervisor/review/1'); // never the 00:00 placeholder
  });
});
