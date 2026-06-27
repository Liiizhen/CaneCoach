import { useState, useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, ArrowRight, CheckCircle2, Clock, Play, Plus, Target, TrendingUp } from 'lucide-react';
import { Badge, Card, StatCard, Button, Spinner } from '../../components/ui';
// import { LineChartWrapper, RadarChartWrapper } from '../../components/charts/Chart';
import { useAuthStore } from '../../stores/authStore';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchTraineeDashboard, fetchSessions } from '../../lib/placeholderService'
import { getTaskLabel, getStatusLabel, getStatusTone } from '../../utils/session';

/*
function scoreLabel(score: number | undefined): string {
  if (!score && score !== 0) return '';
  if (score >= 85) return 'Excellent';
  if (score >= 80) return 'Good';
  return 'Needs Work';
}
*/

export function TraineeDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { speak } = useSpeech();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchTraineeDashboard>> | null>(null);
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Dashboard - DONUT';

    const loadData = async () => {
      try {
        const dashboardData = await fetchTraineeDashboard();
        setData(dashboardData as unknown as Awaited<ReturnType<typeof fetchTraineeDashboard>>);

        const sessions = await fetchSessions();
        const sortedSessions = sessions.sort((a: any, b: any) => {
          const dateA = new Date(a.started_at || a.created_at);
          const dateB = new Date(b.started_at || b.created_at);
          return dateB.getTime() - dateA.getTime();
        });
        setRecentSessions(sortedSessions.slice(0, 5));

        setLoading(false);
        const name = user?.name?.split(' ')[0] || 'User';
        speak(`Welcome back, ${name}`);
      } catch (error) {
        console.error('Failed to load data:', error);
        setLoading(false);
      }
    };

    loadData();
  }, []);

  if (loading || !data) return <Spinner size="lg" label="Loading dashboard" />;

  const statIcons: Record<string, ReactNode> = {
    overallFormScore: <Target size={24} />,
    sessionsThisMonth: <Clock size={24} />,
    improvementRate: <TrendingUp size={24} />,
    coachFeedback: <Award size={24} />,
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Welcome back, {user?.name?.split(' ')[0] || 'User'}</h1>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Object.entries(data.stats).map(([key, stat]) => {
          let displayValue = stat.value;
          if (key === 'overallFormScore') displayValue = `${stat.value}/100`;
          if (key === 'coachFeedback') displayValue = String(stat.value).replace('/5', ' new');
          return <StatCard key={key} icon={statIcons[key]} label={stat.label} value={displayValue} />;
        })}
      </div>
      {/*
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">WEEKLY FORM SCORE TREND</h2>
          <LineChartWrapper
            data={data.weeklyTrend}
            xKey="date"
            lines={[{ dataKey: 'score', color: 'var(--color-accent)', name: 'Form Score' }]}
            description="Weekly form score trend over the last 4 weeks"
            height={250}
          />
        </Card>
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">PERFORMANCE BREAKDOWN</h2>
          <RadarChartWrapper
            data={data.performanceBreakdown}
            angleKey="name"
            values={[{ dataKey: 'value', color: 'var(--color-accent)', name: 'Score' }]}
            description="Performance breakdown across 5 dimensions"
            height={250}
          />
        </Card>
      </div>
      */}
      {/*
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">RECENT SESSIONS</h2>
          <Link to="/trainee/progress" className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] flex items-center gap-1" data-announce="View all sessions link">
            View all <ArrowRight size={14} />
          </Link>
        </div>
        <div className="flex flex-col -mx-6">
          {data.recentSessions.map((s) => (
            <div key={s.id} className="border-t border-[var(--color-border)] px-6 py-4 grid grid-cols-[1fr_auto] gap-4">
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[var(--color-text-primary)]">{s.name}</span>
                  <Badge variant={s.status === 'completed' || s.status === 'reviewed' ? 'success' : 'warning'}>
                    <span className="flex items-center gap-1">
                      {s.status === 'completed' || s.status === 'reviewed' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      {s.status === 'completed' || s.status === 'reviewed' ? 'Reviewed' : 'Pending Review'}
                    </span>
                  </Badge>
                </div>
                <span className="text-xs text-[var(--color-text-secondary)]">{s.date}</span>
                <p className="text-xs text-[var(--color-text-muted)] truncate">{s.notes || '-'}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={s.totalScore != null && s.totalScore >= 85 ? 'success' : s.totalScore != null && s.totalScore >= 80 ? 'info' : s.totalScore != null && s.totalScore >= 60 ? 'warning' : 'danger'}>
                  {s.totalScore ?? 'N/A'} - {scoreLabel(s.totalScore)}
                </Badge>
                <Button variant="ghost" size="sm" onClick={() => navigate(`/trainee/results/${s.id}`)} data-announce={`View Analysis for ${s.name}, on ${s.date}, score ${s.totalScore ?? 'N/A'} - ${scoreLabel(s.totalScore)}, status ${s.status === 'completed' || s.status === 'reviewed' ? 'Reviewed' : 'Pending Review'}`}>View Analysis</Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      */}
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
                    <Badge variant={s.status === 'ended' ? 'success' : 'warning'}>
                      <span className="flex items-center gap-1">
                        {s.status === 'ended' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                        {s.status === 'ended' ? 'Completed' : 'Pending'}
                      </span>
                    </Badge>
                  </div>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {s.started_at ? new Date(s.started_at).toLocaleDateString() : 'No date'}
                  </span>
                  <p className="text-xs text-[var(--color-text-muted)] truncate">Session #{String(s.id).slice(0, 8)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusTone(s.status) === 'success'
                      ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                      : getStatusTone(s.status) === 'warning'
                        ? 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                        : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                    }`}>
                    {getStatusLabel(s.status)}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/trainee/live/${s.id}`)} data-announce={`View Session ${s.id}`}>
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
