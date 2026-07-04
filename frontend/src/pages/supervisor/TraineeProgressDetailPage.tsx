import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, Target, Award, TrendingUp, Filter, ArrowLeft } from 'lucide-react';
import { Card, StatCard, Spinner, Button, Select, Badge } from '../../components/ui';
import { LineChartWrapper, BarChartWrapper } from '../../components/charts/Chart';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchTraineeProgress } from '../../lib/placeholderService';

type MetricKey = 'form' | 'rangeOfMotion' | 'symmetry';

const METRIC_OPTIONS: { key: MetricKey; label: string }[] = [
  { key: 'form', label: 'FORM' },
  { key: 'rangeOfMotion', label: 'RANGE' },
  { key: 'symmetry', label: 'SYMMETRY' },
];

const METRIC_LINE_CONFIG: Record<MetricKey, { dataKey: string; color: string; name: string }> = {
  form: { dataKey: 'form', color: 'var(--color-accent)', name: 'Form' },
  rangeOfMotion: { dataKey: 'rangeOfMotion', color: 'var(--color-success)', name: 'Range of Motion' },
  symmetry: { dataKey: 'symmetry', color: 'var(--color-purple)', name: 'Symmetry' },
};

export function TraineeProgressDetailPage() {
  const { traineeName } = useParams<{ traineeName: string }>();
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchTraineeProgress>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('form');
  const [exerciseFilter, setExerciseFilter] = useState('all');

  const decodedName = decodeURIComponent(traineeName ?? '');

  useEffect(() => {
    document.title = `${decodedName} - Progress - DONUT`;
    speak(`${decodedName}'s Progress page`);
    fetchTraineeProgress().then((d) => {
      setData(d as unknown as Awaited<ReturnType<typeof fetchTraineeProgress>>);
      setLoading(false);
    });
  }, [decodedName]);

  const exerciseOptions = useMemo(() => {
    if (!data) return [{ value: 'all', label: 'All Exercises' }];
    const names = [...new Set(data.sessionLog.map((l) => l.name))];
    return [{ value: 'all', label: 'All Exercises' }, ...names.map((n) => ({ value: n, label: n }))];
  }, [data]);

  const filteredLog = useMemo(() => {
    if (!data || exerciseFilter === 'all') return data?.sessionLog ?? [];
    return data.sessionLog.filter((l) => l.name === exerciseFilter);
  }, [data, exerciseFilter]);

  function scoreColor(s: number) {
    if (s >= 85) return 'var(--color-success)';
    if (s >= 75) return 'var(--color-warning)';
    return 'var(--color-danger)';
  }

  if (loading || !data) return <Spinner size="lg" label="Loading progress" />;

  const stats = [
    { label: 'Total Sessions', value: data.totalSessions, icon: <Calendar size={24} /> },
    { label: 'Avg Form Score', value: data.avgFormScore, icon: <Target size={24} /> },
    { label: 'Best Session', value: data.bestSession, icon: <Award size={24} /> },
    { label: 'Monthly Improvement', value: `${data.monthlyImprovement}%`, icon: <TrendingUp size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/supervisor/dashboard')} data-announce="Back to overview">
          <ArrowLeft size={18} />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">{decodedName} · Progress</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">Supervisor view</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Score Trends Over Time</h2>
          <div className="flex gap-1" role="group" aria-label="Metric toggle">
            {METRIC_OPTIONS.map((opt) => (
              <Button
                key={opt.key}
                variant={selectedMetric === opt.key ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setSelectedMetric(opt.key)}
                aria-pressed={selectedMetric === opt.key}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
        <LineChartWrapper
          data={data.scoreTrends as unknown as Record<string, unknown>[]}
          xKey="date"
          lines={[METRIC_LINE_CONFIG[selectedMetric]]}
          description={`Score trend over time for ${selectedMetric}`}
          height={300}
        />
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_3fr] gap-6">
        <Card padding="lg">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">BY EXERCISE TYPE</h2>
          <BarChartWrapper
            data={data.byExerciseType as unknown as Record<string, unknown>[]}
            xKey="name"
            bars={[{ dataKey: 'score', color: 'var(--color-accent)', name: 'Avg Score' }]}
            description="Average score by exercise type"
            height={300}
            layout="horizontal"
            barColorAccessor={(entry) => {
              const score = entry.score as number;
              if (score >= 85) return 'var(--color-success)';
              if (score >= 80) return 'var(--color-warning)';
              return 'var(--color-danger)';
            }}
          />
        </Card>
        <Card padding="lg">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Session Log</h2>
            <div className="flex items-center gap-2">
              <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
              <Select
                options={exerciseOptions}
                value={exerciseFilter}
                onChange={(e) => setExerciseFilter(e.target.value)}
                className="w-44"
              />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            {filteredLog.map((log) => (
              <div key={log.id} className="flex items-center justify-between py-3 border-b border-[var(--color-border)] first:border-t last:border-b-0">
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <button
                      className="text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent)] transition-colors text-left"
                      onClick={() => navigate(`/supervisor/review/${log.id}`)}
                    >{log.exercise}</button>
                    {log.status === 'pending' && <Badge variant="warning">Pending</Badge>}
                  </div>
                  <span className="text-xs text-[var(--color-text-muted)]">{log.date} · {log.name}{log.coachName ? ` · ${log.coachName}` : ''}</span>
                </div>
                <div className="flex items-center gap-3 text-sm font-medium">
                  <span>F <span style={{ color: scoreColor(log.formScore) }}>{log.formScore}</span></span>
                  <span>R <span style={{ color: scoreColor(log.rangeScore) }}>{log.rangeScore}</span></span>
                  <span>S <span style={{ color: scoreColor(log.symmetryScore) }}>{log.symmetryScore}</span></span>
                  <span className="inline-flex items-center justify-center min-w-[2rem] px-1 py-0.5 rounded-md border-1 text-sm" style={{ borderColor: scoreColor(log.totalScore), color: scoreColor(log.totalScore) }}>{log.totalScore}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Card padding="lg">
        <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">ALL METRICS OVER TIME</h2>
        <LineChartWrapper
          data={data.allMetrics as unknown as Record<string, unknown>[]}
          xKey="date"
          lines={[
            { dataKey: 'form', color: 'var(--color-accent)', name: 'Form' },
            { dataKey: 'rangeOfMotion', color: 'var(--color-success)', name: 'Range of Motion' },
            { dataKey: 'symmetry', color: 'var(--color-purple)', name: 'Symmetry' },
          ]}
          description="All metrics tracked over time"
          height={300}
        />
      </Card>
    </div>
  );
}
