import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Users, Clock, TrendingUp, SquareCheckBig, ChevronRight } from 'lucide-react';
import { Card, StatCard, Button, Spinner, Badge } from '../../components/ui';
import { BarChartWrapper, LineChartWrapper } from '../../components/charts/Chart';
import { useAuthStore } from '../../stores/authStore';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchSupervisorStats } from '../../lib/placeholderService';
import type { SupervisorStats, TraineeSummary } from '../../types';

const TRAINEE_COLORS = ['var(--color-accent)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-danger)', '#3B82F6', '#EC4899'];

export function SupervisorDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { speak } = useSpeech();
  const [data, setData] = useState<SupervisorStats | null>(null);
  const [loading, setLoading] = useState(true);

  const progressLines = useMemo(() =>
    data?.pendingReviewList.map((review, i) => ({
      dataKey: review.traineeName,
      color: TRAINEE_COLORS[i % TRAINEE_COLORS.length],
      name: review.traineeName,
    })) ?? [],
  [data?.pendingReviewList]);

  useEffect(() => {
    document.title = 'Overview - DONUT Supervisor';
    fetchSupervisorStats().then((d) => {
      setData(d as unknown as SupervisorStats);
      setLoading(false);
      speak('Supervisor overview loaded');
    });
  }, []);

  if (loading || !data) return <Spinner size="lg" label="Loading overview" />;

  const stats = [
    { label: 'Active Trainees', value: data.activeTrainees, icon: <Users size={24} /> },
    { label: 'Pending Reviews', value: data.pendingReviews, icon: <Clock size={24} /> },
    { label: 'Group Avg Score', value: `${data.groupAvgScore}`, icon: <TrendingUp size={24} /> },
    { label: 'Reviews This Week', value: data.reviewsThisWeek, icon: <SquareCheckBig size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Supervisor Overview</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{user?.name} · {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6">
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider mb-4">Pending Reviews <Badge variant="warning">{data.pendingReviewList.length}</Badge></h2>
          <div className="flex flex-col">
            {data.pendingReviewList.map((review, i) => (
              <div key={review.sessionId} className={`flex items-center justify-between py-3 -mx-6 px-6 ${i < data.pendingReviewList.length - 1 ? 'border-b border-[var(--color-border)]' : ''}`}>
                <div>
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">{review.traineeName}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">{review.sessionName} · {review.date}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate(`/supervisor/review/${review.sessionId}`)} data-announce={`Review session for ${review.traineeName}, ${review.sessionName} on ${review.date}`}>Review <ArrowRight size={14} /></Button>
              </div>
            ))}
          </div>
        </Card>
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">AVG SCORE BY EXERCISE</h2>
          <BarChartWrapper
            data={data.avgScoreByExercise as unknown as Record<string, unknown>[]}
            xKey="name"
            bars={[{ dataKey: 'score', color: 'var(--color-accent)', name: 'Avg Score' }]}
            description="Average score by exercise type across all trainees"
            height={300}
            layout="horizontal"
          />
        </Card>
      </div>
      <Card padding="lg">
        <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">GROUP PROGRESS TRENDS <Badge variant="info">{data.pendingReviewList.length}</Badge></h2>
        <LineChartWrapper
          data={data.groupProgressTrends as unknown as Record<string, unknown>[]}
          xKey="date"
          lines={progressLines}
          description="Progress trends for trainees with pending reviews"
          height={300}
        />
      </Card>
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">All Trainees</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/supervisor/trainees')} data-announce="View all trainees">
            View All <ArrowRight size={14} />
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <th className="text-left py-2 pr-4 font-medium">TRAINEE</th>
                <th className="text-left py-2 pr-4 font-medium">AVG SCORE</th>
                <th className="text-left py-2 pr-4 font-medium">SESSIONS</th>
                <th className="text-left py-2 pr-4 font-medium">PROGRESS</th>
                <th className="text-right py-2 font-medium">ACTION</th>
              </tr>
            </thead>
            <tbody>
              {data.allTrainees.slice(0, 5).map((trainee: TraineeSummary) => (
                <tr key={trainee.name} className="border-b border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)]/50 transition-colors">
                  <td className="py-3 pr-4 text-[var(--color-text-primary)] font-medium">{trainee.name}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-[var(--color-text-primary)]">{trainee.avgScore}</span>
                      <span className="text-xs text-[var(--color-text-muted)]">/ 100</span>
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[var(--color-text-secondary)]">{trainee.sessions}</td>
                  <td className="py-3 pr-4">
                    <span className={`inline-flex items-center gap-1 text-sm font-medium ${trainee.progress >= 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]'}`}>
                      <TrendingUp size={14} />
                      {trainee.progress > 0 ? '+' : ''}{trainee.progress}%
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/supervisor/trainee-progress/${encodeURIComponent(trainee.name)}`)} data-announce={`View details for ${trainee.name}`}>
                      View <ChevronRight size={14} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
