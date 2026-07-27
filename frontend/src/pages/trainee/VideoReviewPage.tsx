import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { VideoReview } from '../../components/video/VideoReview';
import { useSpeech } from '../../hooks/useSpeech';
import { useUploadStore, type FeedbackEvent } from '../../stores/uploadStore';
import { getSessionEvents, getSessionAnnotations, getSession } from '../../lib/placeholderService';
import { useAuthStore } from '../../stores/authStore';
import { getTaskLabel, formatDate } from '../../utils/session';
import type { VideoAnnotation } from '../../types';
import { Card } from '../../components/ui';

const sampleAnnotations: VideoAnnotation[] = [
  /*
  { id: 'ann-1', timestamp: '00:03', timestampSeconds: 3, text: 'Good initial setup — feet hip-width apart, neutral spine.', coach: 'Coach Rivera', type: 'positive' },
  { id: 'ann-2', timestamp: '00:08', timestampSeconds: 8, text: 'Slight forward lean during descent — keep chest upright.', coach: 'Coach Rivera', type: 'warning' },
  { id: 'ann-3', timestamp: '00:14', timestampSeconds: 14, text: 'Depth is adequate but could go 2 inches lower for full ROM.', coach: 'Coach Rivera', type: 'info' },
  { id: 'ann-4', timestamp: '00:22', timestampSeconds: 22, text: 'Strong lockout at the top — good control throughout.', coach: 'Coach Rivera', type: 'positive' },
  */
];

// speed/rhythm read as tempo hints (info); width/drift/roll are corrective (warning)
const INFO_KINDS = new Set(['speed', 'rhythm']);

function eventToAnnotation(e: FeedbackEvent, i: number): VideoAnnotation {
  const sec = e.t_ms / 1000;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(Math.floor(sec % 60)).padStart(2, '0');
  return {
    id: `ev-${i}`,
    timestamp: `${mm}:${ss}`,
    timestampSeconds: sec,
    text: e.cue.charAt(0).toUpperCase() + e.cue.slice(1),
    coach: 'CaneCoach AI',
    type: INFO_KINDS.has(e.kind) ? 'info' : 'warning',
  };
}

export function VideoReviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { sessionId } = useParams();
  const { speak } = useSpeech();
  const events = useUploadStore((s) => s.events);
  const videoUrl = useUploadStore((s) => s.videoUrl);
  const blobUrl = useUploadStore((s) => s.blobUrl);
  const storeSessionId = useUploadStore((s) => s.sessionId);
  // The store holds the LAST upload; only trust it when this page shows that
  // same session, otherwise an old archived record would play the new video.
  const isArchived = !!sessionId && /^\d+$/.test(sessionId);
  const storeMatches = !isArchived || (storeSessionId != null && String(storeSessionId) === sessionId);
  // opened from the sessions list / after refresh: pull the archived events
  const [fetched, setFetched] = useState<FeedbackEvent[] | null>(null);
  const [notes, setNotes] = useState<any[]>([]);
  const [session, setSession] = useState<any>(null);
  const authUser = useAuthStore((s) => s.user);

  useEffect(() => {
    document.title = 'Video Review - CaneCoach';
    speak('Video Review page');
  }, []);

  useEffect(() => {
    if (!isArchived || (storeMatches && events.length > 0)) return;
    getSessionEvents(sessionId!)
      .then((d) => setFetched(d.events ?? []))
      .catch(() => setFetched([]));
  }, [sessionId, storeMatches, events.length]);

  useEffect(() => {
    if (!isArchived) return;
    getSessionAnnotations(sessionId!)
      .then((d) => setNotes(d.annotations ?? []))
      .catch(() => setNotes([]));
    getSession(sessionId!).then(setSession).catch(() => {});
  }, [sessionId, isArchived]);

  // Real CV feedback from the uploaded clip; fall back to the demo sample.
  const effective = storeMatches && events.length > 0 ? events : (fetched ?? []);
  const annotations = useMemo(() => {
    const evs = effective.length > 0 ? effective.map(eventToAnnotation) : sampleAnnotations;
    const noteAnns = notes.map((n: any) => {
      const sec = n.t_ms / 1000;
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(Math.floor(sec % 60)).padStart(2, '0');
      return { id: `note-${n.id}`, timestamp: `${mm}:${ss}`, timestampSeconds: sec,
               text: n.text, coach: n.author, type: n.kind } as VideoAnnotation;
    });
    return [...evs, ...noteAnns];
  }, [effective, notes]);
  let archived: string | null = null;
  if (isArchived) {
    try {
      const token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || '';
      archived = `/api/videos/${sessionId}?token=${encodeURIComponent(token)}`;
    } catch { /* no token */ }
  }
  const videoSrc = storeMatches ? (videoUrl || blobUrl || archived || null) : archived;

  if (!videoSrc) {
    return (
      <div className="max-w-2xl mx-auto flex flex-col items-center justify-center gap-4 min-h-[60vh]">
        <Card padding="lg" className="w-full text-center">
          <p className="text-lg font-medium text-[var(--color-text-primary)]">No Video Available</p>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">Please upload or record a training video first</p>
          <button
            onClick={() => navigate('/trainee/record')}
            className="mt-4 px-4 py-2 rounded-lg bg-[var(--color-accent)] text-white text-sm font-medium hover:opacity-90"
          >
            Go to Recording
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <VideoReview
        videoSrc={videoSrc}
        athleteName={authUser?.full_name || 'Trainee'}
        sessionName={session ? getTaskLabel(session.task_type) : 'Practice replay'}
        date={session?.started_at ? formatDate(session.started_at) : ''}
        initialAnnotations={annotations}
        onBack={() => navigate((location.state as any)?.from ?? '/trainee/history')}
      />
    </div>
  );
}
