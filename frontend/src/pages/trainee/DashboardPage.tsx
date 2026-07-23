import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, TrendingUp, Play, Plus, ArrowRight } from 'lucide-react';
import { Card, StatCard, Button, Spinner } from '../../components/ui';
import { useAuthStore } from '../../stores/authStore';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchSessions, fetchVideoAnalysisHistory } from '../../lib/placeholderService';
import { getStatusLabel, getStatusTone, formatDate, formatTime, getUploadTaskLabel } from '../../utils/session';
import type { VideoAnalysisRecord } from '../../types';

export function TraineeDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { speak } = useSpeech();
  const [sessionCount, setSessionCount] = useState(0);
  const [weekCount, setWeekCount] = useState(0);
  const [videoHistory, setVideoHistory] = useState<VideoAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Dashboard - CaneCoach';

    const loadData = async () => {
      try {
        const [sessions, history] = await Promise.all([
          fetchSessions(),
          fetchVideoAnalysisHistory(),
        ]);

        setSessionCount((sessions as any[]).length);
        const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
        setWeekCount((sessions as any[]).filter(
          (s: any) => new Date(s.started_at || s.created_at).getTime() >= weekAgo).length);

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

  if (loading) return <Spinner size="lg" label="Loading dashboard" />;

  const stats = [
    { label: 'Total Sessions', value: sessionCount, icon: <Calendar size={24} /> },
    { label: 'This Week', value: weekCount, icon: <TrendingUp size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Welcome back, {user?.full_name || 'User'}</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button variant="primary" size="sm" onClick={() => navigate('/trainee/practice')} data-announce="Start Practice button">
            <Play size={16} /> Start Practice
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/trainee/record')} data-announce="Record or Upload button">
            <Plus size={16} /> Record or Upload
          </Button>
        </div>
      </div>

      {/* ── Stats cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>

      {/* ── RECENT VIDEO ANALYSIS ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">RECENT ANALYSIS</h2>
          <Link to="/trainee/history" className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] flex items-center gap-1" data-announce="View all video analysis link">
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
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">{getUploadTaskLabel(record.taskType)}</span>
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
                    {formatDate(record.date)} · {formatTime(record.date)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/trainee/video-review/${record.id}`, { state: { from: '/trainee/dashboard' } })} data-announce={`View ${getUploadTaskLabel(record.taskType)} from ${formatDate(record.date)}`}>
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
