import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Calendar, ChevronRight, Clock, Target, Award, TrendingUp, ArrowLeft, Filter } from 'lucide-react';
import { Card, StatCard, Spinner, Button, Select } from '../../components/ui';
import { BarChartWrapper } from '../../components/charts/Chart';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchTraineeDetail, fetchSessions, fetchVideoAnalysisHistory } from '../../lib/placeholderService';
import { getTaskLabel, getUploadTaskLabel, getStatusLabel, getStatusTone, formatDate, formatTime } from '../../utils/session';
import type { ReviewListItem, VideoAnalysisRecord } from '../../types';

export function TraineeDetailPage() {
  const { traineeName } = useParams<{ traineeName: string }>();
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchTraineeDetail>> | null>(null);
  const [sessions, setSessions] = useState<ReviewListItem[]>([]);
  const [videoHistory, setVideoHistory] = useState<VideoAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionTaskFilter, setSessionTaskFilter] = useState('all');
  const [videoTaskFilter, setVideoTaskFilter] = useState('all');

  const decodedName = decodeURIComponent(traineeName ?? '');

  useEffect(() => {
    document.title = `${decodedName} - Cane Walking Analysis - DONUT`;
    speak(`${decodedName}'s cane walking analysis`);
    Promise.all([fetchTraineeDetail(), fetchSessions(), fetchVideoAnalysisHistory()]).then(([progress, allSessions, history]) => {
      setData(progress as unknown as Awaited<ReturnType<typeof fetchTraineeDetail>>);
      const traineeSessions = (allSessions as unknown as ReviewListItem[]).filter(
        (s) => s.trainee_name === decodedName
      );
      setSessions(traineeSessions);
      setVideoHistory(history as unknown as VideoAnalysisRecord[]);
      setLoading(false);
    });
  }, [decodedName]);

  const sessionTaskOptions = useMemo(() => {
    if (!sessions.length) return [{ value: 'all', label: 'All Tasks' }];
    const names = Array.from(new Set(sessions.map((s) => s.task_type).filter(Boolean)));
    return [{ value: 'all', label: 'All Tasks' }, ...names.map((n) => ({ value: n!, label: getTaskLabel(n) }))];
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    if (sessionTaskFilter === 'all') return sessions;
    return sessions.filter((s) => s.task_type === sessionTaskFilter);
  }, [sessions, sessionTaskFilter]);

  const videoTaskOptions = useMemo(() => {
    if (!videoHistory.length) return [{ value: 'all', label: 'All Tasks' }];
    const names = Array.from(new Set(videoHistory.map((l) => l.taskType)));
    return [{ value: 'all', label: 'All Tasks' }, ...names.map((n) => ({ value: n, label: getUploadTaskLabel(n) }))];
  }, [videoHistory]);

  const filteredVideoHistory = useMemo(() => {
    if (videoTaskFilter === 'all') return videoHistory;
    return videoHistory.filter((l) => l.taskType === videoTaskFilter);
  }, [videoHistory, videoTaskFilter]);

  if (loading || !data) return <Spinner size="lg" label="Loading progress" />;

  const stats = [
    { label: 'Total Sessions', value: data.totalSessions, icon: <Calendar size={24} /> },
    { label: 'Avg Cane Score', value: data.avgScore, icon: <Target size={24} /> },
    { label: 'Best Session', value: data.bestSession, icon: <Award size={24} /> },
    { label: 'Weekly Streak', value: `${data.weeklyStreak} wk`, icon: <TrendingUp size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/supervisor/dashboard')} data-announce="Back to overview">
          <ArrowLeft size={18} />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">{decodedName} · Cane Walking Analysis</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">Supervisor view</p>
        </div>
      </div>

      {/* ── Stats cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>

      {/* ── BY TASK TYPE ── */}
      <Card padding="lg">
        <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">BY TASK TYPE</h2>
        <BarChartWrapper
          data={data.byTaskType as unknown as Record<string, unknown>[]}
          xKey="name"
          bars={[{ dataKey: 'score', color: 'var(--color-accent)', name: 'Avg Score' }]}
          description="Average score by task type"
          height={300}
          layout="horizontal"
          barColorAccessor={(entry) => {
            const score = entry.score as number;
            if (score >= 85) return 'var(--color-success)';
            if (score >= 75) return 'var(--color-warning)';
            return 'var(--color-danger)';
          }}
        />
      </Card>

      {/* ── Session Log (Live Sessions) ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Session Log</h2>
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
            <Select
              options={sessionTaskOptions}
              value={sessionTaskFilter}
              onChange={(e) => setSessionTaskFilter(e.target.value)}
              className="w-44"
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {filteredSessions.map((session) => (
            <Link
              key={session.id}
              to={`/supervisor/review/${session.id}`}
              className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
              data-announce={`Session ${session.id}: ${getTaskLabel(session.task_type)}, ${getStatusLabel(session.status)}`}
            >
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
                  <span className="text-[var(--color-text-muted)]">
                    #{String(session.id).slice(0, 8)}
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

      {/* ── Video Analysis History ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Video Analysis History</h2>
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
            <Select
              options={videoTaskOptions}
              value={videoTaskFilter}
              onChange={(e) => setVideoTaskFilter(e.target.value)}
              className="w-44"
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {filteredVideoHistory.map((record) => (
            <Link
              key={record.id}
              to={`/supervisor/review/${record.id}`}
              className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
              data-announce={`${record.sessionName}: ${getTaskLabel(record.taskType)}`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <strong className="text-[var(--color-text-primary)]">
                    {record.sessionName}
                  </strong>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusTone(record.status) === 'success'
                      ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                      : getStatusTone(record.status) === 'warning'
                        ? 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                        : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                  }`}>
                    {getStatusLabel(record.status)}
                  </span>
                </div>
                <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                  <span className="flex items-center gap-1">
                    <Calendar size={14} />
                    {formatDate(record.date)}
                  </span>
                  <span>{getTaskLabel(record.taskType)}</span>
                  {record.coachName && <span>{record.coachName}</span>}
                </div>
              </div>
              <div className="flex items-center gap-3 text-sm font-medium shrink-0">
              </div>
              <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
            </Link>
          ))}
          {filteredVideoHistory.length === 0 && (
            <p className="text-center text-[var(--color-text-muted)] py-8">No video analysis records found.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
