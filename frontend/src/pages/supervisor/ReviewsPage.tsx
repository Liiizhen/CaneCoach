import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, Clock, Trash2 } from 'lucide-react';
import { Search, Filter } from 'lucide-react';
import { Card, Spinner, Select, Modal, Button } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchAllReviews, deleteSession } from '../../lib/placeholderService';
import { useNotificationStore } from '../../stores/notificationStore';
import type { ReviewListItem } from '../../types';
import { getTaskLabel, getStatusLabel, getStatusTone, formatDate, formatTime } from '../../utils/session';

export function ReviewsPage() {
  const { speak } = useSpeech();
  const [data, setData] = useState<ReviewListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [taskFilter, setTaskFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const { addNotification } = useNotificationStore();

  const token = (() => {
    try { return JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || ''; } catch { return ''; }
  })();

  const fmtDur = (ms?: number | null) => {
    if (!ms) return null;
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const handleDelete = (e: React.MouseEvent, id: number) => {
    e.preventDefault();          // the row is a Link — don't navigate
    e.stopPropagation();
    setPendingDelete(id);
    speak('Confirm session deletion');
  };

  const confirmDelete = async () => {
    if (pendingDelete == null) return;
    const id = pendingDelete;
    setPendingDelete(null);
    try {
      await deleteSession(id);
      setData((prev) => prev.filter((x: any) => x.id !== id));
      speak('Session deleted');
      addNotification({ type: 'success', message: 'Session deleted' });
    } catch (err: any) {
      addNotification({ type: 'error', message: err.message || 'Failed to delete session' });
    }
  };

  useEffect(() => {
    document.title = 'Reviews - CaneCoach Supervisor';
    speak('Reviews page');
    fetchAllReviews().then((d) => {
      setData(d as unknown as ReviewListItem[]);
      setLoading(false);
    });
  }, []);

  const traineeOptions = useMemo(() => {
    // keyed by email: display names are not unique
    const seen = new Map<string, string>();
    data.forEach((r) => { if (!seen.has(r.trainee_email)) seen.set(r.trainee_email, r.trainee_name); });
    return [{ value: 'all', label: 'All Trainees' },
      ...Array.from(seen, ([email, name]) => ({ value: email, label: `${name} (${email})` }))];
  }, [data]);

  const [traineeFilter, setTraineeFilter] = useState('all');

  const filteredData = useMemo(() => {
    let list = data;
    if (sourceFilter !== 'all') {
      list = list.filter((r) => (r.source || 'live') === sourceFilter);
    }
    if (taskFilter !== 'all') {
      list = list.filter((r) => r.task_type === taskFilter);
    }
    if (traineeFilter !== 'all') {
      list = list.filter((r) => r.trainee_email === traineeFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((r) => r.trainee_name.toLowerCase().includes(q) || r.trainee_email.toLowerCase().includes(q));
    }
    return list;
  }, [data, sourceFilter, taskFilter, traineeFilter, search]);

  if (loading) return <Spinner size="lg" label="Loading reviews" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Sessions</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">All trainee live practices and uploaded analyses</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            type="text"
            placeholder="Search trainee or session..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-colors"
            aria-label="Search reviews"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
          <Select
            options={[
              { value: 'all', label: 'All Types' },
              { value: 'live', label: 'Live Practice' },
              { value: 'upload', label: 'Uploaded Analysis' },
            ]}
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="w-40"
          />
          <Select
            options={[
              { value: 'all', label: 'All Tasks' },
              { value: 'sweep', label: getTaskLabel('sweep') },
              { value: 'hand', label: getTaskLabel('hand') },
            ]}
            value={taskFilter}
            onChange={(e) => setTaskFilter(e.target.value)}
            className="w-48"
          />
          <Select
            options={traineeOptions}
            value={traineeFilter}
            onChange={(e) => setTraineeFilter(e.target.value)}
            className="w-40"
          />
        </div>
      </div>
      <Card padding="lg">
        <div className="flex flex-col gap-2">
          {filteredData.map((session) => (
            <Link
              key={session.id}
              to={session.status === 'live' ? `/supervisor/live/${session.id}` : `/supervisor/review/${session.id}`}
              state={{ from: '/supervisor/reviews' }}
              className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
              data-announce={`Session ${session.id}: ${getTaskLabel(session.task_type)}, ${getStatusLabel(session.status)}`}
            >
                <img
                  src={`/api/videos/${session.id}/thumb?token=${encodeURIComponent(token)}`}
                  alt=""
                  className="w-20 h-12 rounded object-cover bg-[var(--color-bg-tertiary)] shrink-0"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <strong className="text-[var(--color-text-primary)]">
                    {getTaskLabel(session.task_type)}
                  </strong>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusTone(session.status) === 'success'
                      ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                      : getStatusTone(session.status) === 'warning'
                        ? 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                        : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                    }`}>
                    {getStatusLabel(session.status)}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    (session.source || 'live') === 'upload'
                      ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                      : 'bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                  }`}>
                    {(session.source || 'live') === 'upload' ? 'Uploaded Analysis' : 'Live Practice'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    (session as any).reviewed
                      ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                      : 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                  }`}>
                    {(session as any).reviewed ? 'Reviewed' : 'Not reviewed'}
                  </span>
                </div>
                <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                  <span className="flex items-center gap-1">
                    <Calendar size={14} />
                    {formatDate(session.started_at)}
                  </span>
                  {session.started_at && (
                    <span className="flex items-center gap-1">
                      <Clock size={14} />
                      {formatTime(session.started_at)}
                    </span>
                  )}
                  {(session as any).duration_ms && (
                    <span>{fmtDur((session as any).duration_ms)}</span>
                  )}
                  <span className="text-[var(--color-text-muted)]">
                    {(session as any).cue_count > 0 ? `${(session as any).cue_count} cues` : 'clean run'}
                  </span>
                  {session.trainee_email && (
                    <span className="flex items-center gap-1">
                      {session.trainee_name}({session.trainee_email})
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={(e) => handleDelete(e, session.id as unknown as number)}
                aria-label={`Delete session ${session.id}`}
                data-announce={`Delete session ${session.id} button`}
                className="p-2 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
              >
                <Trash2 size={18} />
              </button>
              <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
            </Link>
          ))}
        </div>
      </Card>
      <Modal isOpen={pendingDelete != null} onClose={() => setPendingDelete(null)} title="Delete session" size="sm">
        <p className="text-sm text-[var(--color-text-secondary)]">
          This will permanently remove the trainee's session, its feedback history and any stored video. This cannot be undone.
        </p>
        <div className="flex gap-3 mt-5">
          <Button variant="secondary" fullWidth onClick={() => setPendingDelete(null)} data-announce="Cancel deletion button">Cancel</Button>
          <Button variant="danger" fullWidth onClick={confirmDelete} data-announce="Confirm deletion button">Delete</Button>
        </div>
      </Modal>
    </div>
  );
}
