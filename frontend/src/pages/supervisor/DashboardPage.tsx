import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Users, Calendar, Clock, Radio, ShieldCheck } from 'lucide-react';
import { Card, StatCard, Button, Spinner } from '../../components/ui';
// import { BarChartWrapper, LineChartWrapper } from '../../components/charts/Chart';
import { useAuthStore } from '../../stores/authStore';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchSupervisorStats, fetchAllTrainees, fetchSessions } from '../../lib/placeholderService';
import type { SupervisorStats, TraineeSummary } from '../../types';
import { getTaskLabel, getStatusLabel, getStatusTone, formatDate, formatTime } from '../../utils/session';

// const TRAINEE_COLORS = ['var(--color-accent)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-danger)', '#3B82F6', '#EC4899'];

export function SupervisorDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { speak } = useSpeech();
  const [data, setData] = useState<SupervisorStats | null>(null);
  const [linkedTrainees, setLinkedTrainees] = useState<TraineeSummary[]>([]);
  const [allSessions, setAllSessions] = useState<any[]>([]);
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  /*
  const progressLines = useMemo(() =>
    data?.pendingReviewList.map((review, i) => ({
      dataKey: review.traineeName,
      color: TRAINEE_COLORS[i % TRAINEE_COLORS.length],
      name: review.traineeName,
    })) ?? [],
  [data?.pendingReviewList]);
  */

  useEffect(() => {
    document.title = 'Overview - DONUT Supervisor';

    const loadData = async () => {
      try {
        fetchSupervisorStats().then((d) => {
          setData(d as unknown as SupervisorStats);
        });

        const sessions = await fetchSessions();
        setAllSessions(sessions);
        const sortedSessions = sessions.sort((a: any, b: any) => {
          const dateA = new Date(a.started_at || a.created_at);
          const dateB = new Date(b.started_at || b.created_at);
          return dateB.getTime() - dateA.getTime();
        });
        setRecentSessions(sortedSessions.slice(0, 5));

        const allTrainees = await fetchAllTrainees();
        const sortedTrainees = allTrainees.sort((a: any, b: any) => {
          const dateA = new Date(a.linked_at || a.linked_at);
          const dateB = new Date(b.linked_at || b.linked_at);
          return dateB.getTime() - dateA.getTime();
        });
        setLinkedTrainees(sortedTrainees.slice(0, 5));

        setLoading(false);
        speak('Supervisor overview loaded');
      } catch (error) {
        console.error('Failed to load data:', error);
        setLoading(false);
      }
    };

    loadData();
  }, []);

  if (loading || !data) return <Spinner size="lg" label="Loading overview" />;

  const stats = [
    { label: 'Linked Trainees', value: linkedTrainees.length, icon: <Users size={24} /> },
    { label: 'Live Sessions', value: allSessions.length, icon: <Radio size={24} /> },
    { label: 'Backend-enforced access', value: `RBAC`, icon: <ShieldCheck size={24} /> },
    // { label: 'Reviews This Week', value: data.reviewsThisWeek, icon: <SquareCheckBig size={24} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Supervisor Overview</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{user?.full_name} · {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
        ))}
      </div>
      {/*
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
      */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6">
        <Card padding="lg">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Linked Trainees</h2>
            <Link to="/supervisor/trainees" className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] flex items-center gap-1" data-announce="View all trainees link">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          <div className="flex flex-col -mx-6">
            {linkedTrainees.length === 0 ? (
              <div className="text-center py-8 text-[var(--color-text-secondary)]">
                No trainees found.
              </div>
            ) : (
              linkedTrainees.map((trainee) => (
                <div key={trainee.id} className="border-t border-[var(--color-border)] px-6 py-4 grid grid-cols-[1fr_auto] gap-4">
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">{trainee.full_name}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${trainee.role === 'trainee'
                        ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]' : 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                        }`}>
                        {trainee.role}
                      </span>
                      {/*
                      <Badge variant={s.status === 'ended' ? 'success' : 'warning'}>
                        <span className="flex items-center gap-1">
                          {s.status === 'ended' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                          {s.status === 'ended' ? 'Completed' : 'Pending'}
                        </span>
                      </Badge>
                      */}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                      <span className="flex items-center gap-1">
                        <Calendar size={14} />
                        {formatDate(trainee.linked_at)}
                      </span>
                      {trainee.linked_at && (
                        <span className="flex items-center gap-1">
                          <Clock size={14} />
                          {formatTime(trainee.linked_at)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] truncate">{trainee.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {/*
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/supervisor/trainee-progress/${encodeURIComponent(trainee.full_name)}`)} data-announce={`View Trainee ${trainee.id}`}>
                    */}
                    <Button variant="ghost" size="sm" data-announce={`View Trainee ${trainee.id}`}>
                      View
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
        <Card padding="lg">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Recent Sessions</h2>
            <Link to="/supervisor/reviews" className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] flex items-center gap-1" data-announce="View all sessions link">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          <div className="flex flex-col -mx-6">
            {recentSessions.length === 0 ? (
              <div className="text-center py-8 text-[var(--color-text-secondary)]">
                No sessions found.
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
                    <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                      <span className="flex items-center gap-1">
                        <Calendar size={14} />
                        {formatDate(s.started_at)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={14} />
                        {formatTime(s.started_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                      <span className="flex items-center gap-1">
                        {s.trainee_name}({s.trainee_email})
                      </span>
                      <p className="text-xs text-[var(--color-text-muted)] truncate">#{String(s.id).slice(0, 8)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/supervisor/review/${s.id}`)} data-announce={`View Session ${s.id}`}>
                      View
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
