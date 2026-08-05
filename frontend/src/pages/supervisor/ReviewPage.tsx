import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { VideoReview } from '../../components/video/VideoReview';
import { Spinner } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { useAuthStore } from '../../stores/authStore';
import { getSession, getSessionEvents, getSessionAnnotations, addSessionAnnotation, editSessionAnnotation, deleteSessionAnnotation, deleteSessionEvent, editSessionEvent } from '../../lib/placeholderService';
import { getTaskLabel, formatDate } from '../../utils/session';
import type { VideoAnnotation } from '../../types';

const INFO_KINDS = new Set(['speed', 'rhythm']);

function fmt(sec: number) {
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function ReviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { sessionId } = useParams<{ sessionId: string }>();
  const { speak } = useSpeech();
  const { user } = useAuthStore();
  const [session, setSession] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Review Session - CaneCoach';
    speak('Review Session page');
    if (!sessionId) return;
    Promise.all([
      getSession(sessionId),
      getSessionEvents(sessionId).catch(() => ({ events: [] })),
      getSessionAnnotations(sessionId).catch(() => ({ annotations: [] })),
    ]).then(([s, ev, an]) => {
      if ((s as any)?.status === 'live') {   // still streaming -> the watch page, replays don't exist yet
        navigate(`/supervisor/live/${sessionId}`, { replace: true, state: location.state });
        return;
      }
      setSession(s);
      setEvents(ev.events ?? []);
      setNotes(an.annotations ?? []);
      setLoading(false);
    }).catch((err: any) => {
      const msg = err?.message || 'Failed to load session';
      setError(msg);
      setLoading(false);
      speak(msg);
    });
  }, [sessionId]);

  const annotations = useMemo(() => {
    const evAnns = events.map((e: any, i: number) => ({
      id: `ev-${e.id ?? i}`, timestamp: fmt(e.t_ms / 1000), timestampSeconds: e.t_ms / 1000,
      text: e.cue.charAt(0).toUpperCase() + e.cue.slice(1), coach: 'CaneCoach AI',
      type: INFO_KINDS.has(e.kind) ? 'info' : 'warning',
    } as VideoAnnotation));
    const noteAnns = notes.map((n: any) => ({
      id: `note-${n.id}`, timestamp: fmt(n.t_ms / 1000), timestampSeconds: n.t_ms / 1000,
      text: n.text, coach: n.author, type: n.kind,
    } as VideoAnnotation));
    return [...evAnns, ...noteAnns];
  }, [events, notes]);

  if (error) return (
    <div role="alert" className="max-w-md mx-auto mt-16 p-6 text-center border border-[var(--color-border)] rounded-[var(--radius-card)] bg-[var(--color-bg-secondary)]">
      <p className="text-lg font-semibold text-[var(--color-text-primary)] mb-1">Can&apos;t open this session</p>
      <p className="text-sm text-[var(--color-text-secondary)] mb-4">
        {/403|not allowed/i.test(error)
          ? 'This session belongs to a trainee who is not linked to you.'
          : error}
      </p>
      <button onClick={() => navigate(-1)} className="text-sm text-[var(--color-accent)] hover:underline">Go back</button>
    </div>
  );
  if (loading || !session) return <Spinner size="lg" label="Loading session" />;

  let videoSrc = '';
  try {
    const token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || '';
    videoSrc = `/api/videos/${sessionId}?token=${encodeURIComponent(token)}`;
  } catch { /* no token */ }

  return (
    <VideoReview
      videoSrc={videoSrc}
      athleteName={session.trainee_name || 'Trainee'}
      sessionName={getTaskLabel(session.task_type)}
      date={session.started_at ? formatDate(session.started_at) : ''}
      coachName={user?.full_name || 'Coach'}
      initialAnnotations={annotations}
      canAnnotate
      onAddNote={async (t_ms, kind, text) => {
        try {
          const saved = await addSessionAnnotation(sessionId!, t_ms, kind, text);
          setNotes((prev) => [...prev, saved]);
          return null;   // state update re-renders with the persisted note
        } catch {
          return null;
        }
      }}
      onDeleteNote={(id) => {
        deleteSessionAnnotation(id).catch(() => {});
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }}
      onEditNote={async (id, kind, text) => {
        const n = notes.find((x) => x.id === id);
        try {
          const updated = await editSessionAnnotation(id, n?.t_ms ?? 0, kind, text);
          setNotes((prev) => prev.map((x) => (x.id === id ? updated : x)));
        } catch { /* keep local state; next refresh reconciles */ }
      }}
      onEditEvent={async (id, cue) => {
        try {
          const updated = await editSessionEvent(id, cue);
          setEvents((prev) => prev.map((e) => (e.id === id ? updated : e)));
        } catch { /* next refresh reconciles */ }
      }}
      onDeleteEvent={(id) => {
        deleteSessionEvent(id).catch(() => {});
        setEvents((prev) => prev.filter((e) => e.id !== id));
      }}
      onBack={() => navigate((location.state as any)?.from ?? '/supervisor/reviews')}
    />
  );
}
