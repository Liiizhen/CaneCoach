import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Clock, ChevronRight } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchSessions } from '../../lib/placeholderService';
import { getTaskLabel, getStatusLabel, getStatusTone, formatDate, formatTime } from '../../utils/session';

export function SessionsListPage() {
  const navigate = useNavigate();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Sessions - DONUT';
    speak('Sessions list page');
    loadSessions();
  }, []);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const data = await fetchSessions();
      setSessions(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load sessions');
      speak(err.message || 'Failed to load sessions');
      addNotification({ type: 'error', message: err.message || 'Failed to load sessions' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[var(--color-text-primary)]">Live Cane Practice</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">View and manage your training history</p>
        </div>
        <Button 
          onClick={() => navigate('/trainee/session/new')}
          data-announce="New Session button"
        >
          New Session
        </Button>
      </div>

      <Card padding="lg">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-[var(--color-text-secondary)]">Loading sessions...</div>
          </div>
        ) : error ? (
          <div className="p-4 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/20 rounded-[var(--radius-card)] text-sm text-[var(--color-danger)]" role="alert">
            {error}
          </div>
        ) : sessions.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-4xl mb-3 text-[var(--color-text-muted)]">📋</div>
            <p className="text-[var(--color-text-secondary)]">No sessions found.</p>
            <p className="text-sm text-[var(--color-text-muted)] mt-1">Start your first practice session today.</p>
            <Button 
              variant="secondary" 
              className="mt-4"
              onClick={() => navigate('/trainee/session/new')}
              data-announce="Create first session button"
            >
              Create First Session
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {sessions.map((session) => (
              <Link
                key={session.id}
                to={`/trainee/live/${session.id}`}
                className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
                data-announce={`Session ${session.id}: ${getTaskLabel(session.task_type)}, ${getStatusLabel(session.status)}`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <strong className="text-[var(--color-text-primary)]">
                      {getTaskLabel(session.task_type)}
                    </strong>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      getStatusTone(session.status) === 'success' 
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
                      {formatDate(session.started_at || session.created_at)}
                    </span>
                    {session.started_at && (
                      <span className="flex items-center gap-1">
                        <Clock size={14} />
                        {formatTime(session.started_at)}
                      </span>
                    )}
                    {session.id && (
                      <span className="text-[var(--color-text-muted)]">
                        #{String(session.id).slice(0, 8)}
                      </span>
                    )}
                  </div>
                </div>
                <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}