import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, Clock } from 'lucide-react';
import { Search, Filter } from 'lucide-react';
import { Card, Spinner, Select } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchAllReviews } from '../../lib/placeholderService';
import type { ReviewListItem } from '../../types';
import { getTaskLabel, getStatusLabel, getStatusTone, formatDate, formatTime } from '../../utils/session';

export function ReviewsPage() {
  const { speak } = useSpeech();
  const [data, setData] = useState<ReviewListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    document.title = 'Reviews - DONUT Supervisor';
    speak('Reviews page');
    fetchAllReviews().then((d) => {
      setData(d as unknown as ReviewListItem[]);
      setLoading(false);
    });
  }, []);

  const traineeOptions = useMemo(() => {
    const names = Array.from(new Set(data.map((r) => r.trainee_name)));
    return [{ value: 'all', label: 'All Trainees' }, ...names.map((n) => ({ value: n, label: n }))];
  }, [data]);

  const [traineeFilter, setTraineeFilter] = useState('all');

  const filteredData = useMemo(() => {
    let list = data;
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (traineeFilter !== 'all') {
      list = list.filter((r) => r.trainee_name === traineeFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((r) => r.trainee_name.toLowerCase().includes(q) || r.trainee_email.toLowerCase().includes(q));
    }
    return list;
  }, [data, statusFilter, traineeFilter, search]);

  if (loading) return <Spinner size="lg" label="Loading reviews" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Reviews</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">All trainee sessions</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            type="text"
            placeholder="Search trainee or session..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-colors"
            aria-label="Search reviews"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
          <Select
            options={[
              { value: 'all', label: 'All Status' },
              { value: 'live', label: 'Live' },
              { value: 'other', label: 'Other' },
            ]}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-36"
          />
          <Select
            options={traineeOptions}
            value={traineeFilter}
            onChange={(e) => setTraineeFilter(e.target.value)}
            className="w-40"
          />
        </div>
      </div>
      <Card padding="lg">
        <div className="flex flex-col gap-2">
          {filteredData.map((session) => (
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
                  {session.trainee_email && (
                    <span className="flex items-center gap-1">
                      {session.trainee_name}({session.trainee_email})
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
      </Card>
    </div>
  );
}
