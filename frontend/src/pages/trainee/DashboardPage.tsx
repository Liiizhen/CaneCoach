import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Target, Award, TrendingUp, Play, Plus, ArrowRight } from 'lucide-react';
import { Card, StatCard, Button, Spinner } from '../../components/ui';
import { BarChartWrapper } from '../../components/charts/Chart';
import { useAuthStore } from '../../stores/authStore';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchTraineeDashboard, fetchSessions, fetchVideoAnalysisHistory } from '../../lib/placeholderService';
import { getTaskLabel, getStatusLabel, getStatusTone, formatDate, getUploadTaskLabel } from '../../utils/session';
import type { VideoAnalysisRecord } from '../../types';

export function TraineeDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { speak } = useSpeech();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchTraineeDashboard>> | null>(null);
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [videoHistory, setVideoHistory] = useState<VideoAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Dashboard - DONUT';

    const loadData = async () => {
      try {
        const [progress, sessions, history] = await Promise.all([
          fetchTraineeDashboard(),
          fetchSessions(),
          fetchVideoAnalysisHistory(),
        ]);

        setData(progress as unknown as Awaited<ReturnType<typeof fetchTraineeDashboard>>);

        const sortedSessions = (sessions as any[]).sort((a: any, b: any) => {
          const dateA = new Date(a.started_at || a.created_at);
          const dateB = new Date(b.started_at || b.created_at);
          return dateB.getTime() - dateA.getTime();
        });
        setRecentSessions(sortedSessions.slice(0, 5));

        setVideoHistory((history as unknown as VideoAnalysisRecord[]).slice(0, 5));

        setLoading(false);
        const name = user?.full_name || 'User';
        speak(`Welcome back, ${name}`);
      } catch (error) {
        console.error('Failed to load data:', error);
        setLoading(false);
      }
    };

    loadData();
  }, []);

  if (loading || !data) return <Spinner size="lg" label="Loading dashboard" />;

  const stats = [
    { label: 'Total Sessions', value: data.totalSessions, icon: <Calendar size={24} /> },
    { label: 'Avg Cane Score', value: data.avgScore, icon: <Target size={24} /> },
    { label: 'Best Session', value: data.bestSession, icon: <Award size={24} /> },
    { label: 'Weekly Streak', value: `${data.weeklyStreak} wk`, icon: <TrendingUp size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Welcome back, {user?.full_name || 'User'}</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button variant="primary" size="sm" onClick={() => navigate('/trainee/session/new')} data-announce="Start Practice button">
            <Play size={16} /> Start Practice
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/trainee/record')} data-announce="Record or Upload button">
            <Plus size={16} /> Record or Upload
          </Button>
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

      {/* ── RECENT SESSIONS ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">RECENT SESSIONS</h2>
          <Link to="/trainee/sessions" className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] flex items-center gap-1" data-announce="View all sessions link">
            View all <ArrowRight size={14} />
          </Link>
        </div>
        <div className="flex flex-col -mx-6">
          {recentSessions.length === 0 ? (
            <div className="text-center py-8 text-[var(--color-text-secondary)]">
              No sessions found. Start your first practice session today.
            </div>
          ) : (
            recentSessions.map((s) => (
              <div key={s.id} className="border-t border-[var(--color-border)] px-6 py-4 grid grid-cols-[1fr_auto] gap-4">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">{getTaskLabel(s.task_type)}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusTone(s.status) === 'success'
                      ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                      : getStatusTone(s.status) === 'warning'
                        ? 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                        : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                      }`}>
                      {getStatusLabel(s.status)}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {s.started_at ? new Date(s.started_at).toLocaleDateString() : 'No date'}
                  </span>
                  <p className="text-xs text-[var(--color-text-muted)] truncate">Session #{String(s.id).slice(0, 8)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/trainee/live/${s.id}`)} data-announce={`View Session ${s.id}`}>
                    View
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* ── RECENT VIDEO ANALYSIS ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">RECENT VIDEO ANALYSIS</h2>
          <Link to="/trainee/record" className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] flex items-center gap-1" data-announce="View all video analysis link">
            View all <ArrowRight size={14} />
          </Link>
        </div>
        <div className="flex flex-col -mx-6">
          {videoHistory.length === 0 ? (
            <div className="text-center py-8 text-[var(--color-text-secondary)]">
              No video analysis records yet. Upload or record your first session.
            </div>
          ) : (
            videoHistory.map((record) => (
              <div key={record.id} className="border-t border-[var(--color-border)] px-6 py-4 grid grid-cols-[1fr_auto] gap-4">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">{record.sessionName}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusTone(record.status) === 'success'
                        ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                        : getStatusTone(record.status) === 'warning'
                          ? 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                          : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                    }`}>
                      {getStatusLabel(record.status)}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {formatDate(record.date)} · {getUploadTaskLabel(record.taskType)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/trainee/results/${record.id}`)} data-announce={`View ${record.sessionName}`}>
                    View
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
