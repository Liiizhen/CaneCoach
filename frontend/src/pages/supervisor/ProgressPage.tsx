import { useState, useEffect, useMemo } from 'react';
import { TrendingUp, Award, Users, BarChart3 } from 'lucide-react';
import { Card, StatCard, Spinner } from '../../components/ui';
import { LineChartWrapper, BarChartWrapper } from '../../components/charts/Chart';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchSupervisorStats, fetchAllTrainees } from '../../lib/placeholderService';
import type { SupervisorStats, TraineeSummary } from '../../types';

const PROGRESS_COLORS = ['var(--color-accent)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-danger)', '#3B82F6', '#EC4899'];

export function SupervisorProgressPage() {
  const { speak } = useSpeech();
  const [stats, setStats] = useState<SupervisorStats | null>(null);
  const [trainees, setTrainees] = useState<TraineeSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Reports - DONUT Supervisor';
    speak('Reports page');
    Promise.all([
      fetchSupervisorStats(),
      fetchAllTrainees(),
    ]).then(([s, t]) => {
      setStats(s as unknown as SupervisorStats);
      setTrainees(t as unknown as TraineeSummary[]);
      setLoading(false);
    });
  }, []);

  const progressLines = useMemo(() => {
    if (!stats || stats.groupProgressTrends.length === 0) return [];
    const traineeKeys = Object.keys(stats.groupProgressTrends[0]).filter((k) => k !== 'date');
    return traineeKeys.map((name, i) => ({
      dataKey: name,
      color: PROGRESS_COLORS[i % PROGRESS_COLORS.length],
      name,
    }));
  }, [stats]);

  const topPerformer = useMemo(() => {
    if (trainees.length === 0) return null;
    return trainees.reduce((best, t) => t.avgScore > best.avgScore ? t : best);
  }, [trainees]);

  const mostImproved = useMemo(() => {
    if (trainees.length === 0) return null;
    return trainees.reduce((best, t) => t.progress > best.progress ? t : best);
  }, [trainees]);

  if (loading || !stats) return <Spinner size="lg" label="Loading reports" />;

  const statCards = [
    { label: 'Active Trainees', value: trainees.length, icon: <Users size={24} /> },
    { label: 'Group Avg Score', value: stats.groupAvgScore, icon: <BarChart3 size={24} /> },
    { label: 'Top Performer', value: topPerformer ? `${topPerformer.name} (${topPerformer.avgScore})` : '-', icon: <Award size={24} /> },
    { label: 'Most Improved', value: mostImproved ? `${mostImproved.name} (+${mostImproved.progress}%)` : '-', icon: <TrendingUp size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Reports</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">Performance analytics</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>
      <Card padding="lg">
        <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">Score Trends Over Time</h2>
        <LineChartWrapper
          data={stats.groupProgressTrends as unknown as Record<string, unknown>[]}
          xKey="date"
          lines={progressLines}
          description="Overall score trends over time"
          height={300}
        />
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">BY EXERCISE TYPE</h2>
          <BarChartWrapper
            data={stats.avgScoreByExercise as unknown as Record<string, unknown>[]}
            xKey="name"
            bars={[{ dataKey: 'score', color: 'var(--color-accent)', name: 'Avg Score' }]}
            description="Average score by exercise type across all trainees"
            height={300}
            layout="horizontal"
          />
        </Card>
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">Trainee Score Comparison</h2>
          <BarChartWrapper
            data={trainees.map((t) => ({ name: t.name, score: t.avgScore })) as unknown as Record<string, unknown>[]}
            xKey="name"
            bars={[{ dataKey: 'score', color: 'var(--color-accent)', name: 'Avg Score' }]}
            description="Average score comparison across all trainees"
            height={300}
          />
        </Card>
      </div>
    </div>
  );
}
