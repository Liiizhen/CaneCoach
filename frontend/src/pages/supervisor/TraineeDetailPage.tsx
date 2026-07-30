import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Calendar, ChevronRight, Clock, TrendingUp, ArrowLeft, Filter } from 'lucide-react';
import { Card, StatCard, Spinner, Button, Select } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchSessions, fetchAllTrainees } from '../../lib/placeholderService';
import { getTaskLabel, formatDate, formatTime } from '../../utils/session';
import type { ReviewListItem } from '../../types';

export function TraineeDetailPage() {
  const { traineeId } = useParams<{ traineeId: string }>();
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [sessions, setSessions] = useState<ReviewListItem[]>([]);
  const [traineeLabel, setTraineeLabel] = useState('Trainee');
  const [loading, setLoading] = useState(true);
  const [taskFilter, setTaskFilter] = useState('all');

  const token = (() => {
    try { return JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || ''; } catch { return ''; }
  })();

  const fmtDur = (ms?: number | null) => {
    if (!ms) return null;
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  useEffect(() => {
    // id-keyed on purpose: display names are not unique
    Promise.all([fetchSessions(), fetchAllTrainees()]).then(([allSessions, trainees]) => {
      setSessions((allSessions as unknown as ReviewListItem[]).filter(
        (s: any) => String(s.owner_id) === traineeId
      ));
      const t = (trainees as any[]).find((x) => String(x.id) === traineeId);
      const label = t ? t.full_name : 'Trainee';
      setTraineeLabel(label);
      document.title = `${label} - Cane Walking Analysis - CaneCoach`;
      speak(`${label}'s cane walking analysis`);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [traineeId]);

  const taskOptions = useMemo(() => {
    if (!sessions.length) return [{ value: 'all', label: 'All Tasks' }];
    const names = Array.from(new Set(sessions.map((s) => s.task_type).filter(Boolean)));
    return [{ value: 'all', label: 'All Tasks' }, ...names.map((n) => ({ value: n!, label: getTaskLabel(n) }))];
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    if (taskFilter === 'all') return sessions;
    return sessions.filter((s) => s.task_type === taskFilter);
  }, [sessions, taskFilter]);

  if (loading) return <Spinner size="lg" label="Loading progress" />;

  const stats = [
    { label: 'Total Sessions', value: sessions.length, icon: <Calendar size={24} /> },
    { label: 'This Week', value: sessions.filter((s) => new Date(s.started_at).getTime() >= Date.now() - 7 * 24 * 3600 * 1000).length, icon: <TrendingUp size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/supervisor/dashboard')} data-announce="Back to overview">
          <ArrowLeft size={18} />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">{traineeLabel} · Cane Walking Analysis</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">Supervisor view</p>
        </div>
      </div>

      {/* ── Stats cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>

      {/* ── Sessions (live practices and uploads in one list) ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Sessions</h2>
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
            <Select
              options={taskOptions}
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              className="w-44"
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {filteredSessions.map((session) => (
            <Link
              key={session.id}
              to={`/supervisor/review/${session.id}`}
              state={{ from: `/supervisor/trainee/${traineeId}` }}
              className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
              data-announce={`${getTaskLabel(session.task_type)} on ${formatDate(session.started_at)}`}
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
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    ((session as any).source || 'live') === 'upload'
                      ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                      : 'bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                  }`}>
                    {((session as any).source || 'live') === 'upload' ? 'Uploaded Analysis' : 'Live Practice'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    (session as any).reviewed
                      ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                      : 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                  }`}>
                    {(session as any).reviewed ? 'Reviewed' : 'Not reviewed'}
                  </span>
                  {(session.status === 'live' || (session as any).status === 'streaming') && (
                    <Link
                      to={`/supervisor/live/${session.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--color-success)]/10 text-[var(--color-success)] hover:bg-[var(--color-success)]/20"
                    >
                      ● Live now — watch
                    </Link>
                  )}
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
                </div>
              </div>
              <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
            </Link>
          ))}
          {filteredSessions.length === 0 && (
            <p className="text-center text-[var(--color-text-muted)] py-8">No sessions found.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
