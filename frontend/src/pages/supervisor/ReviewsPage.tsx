import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter } from 'lucide-react';
import { Card, Badge, Button, Spinner, Select } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchAllReviews } from '../../lib/placeholderService';
import type { ReviewListItem } from '../../types';

export function ReviewsPage() {
  const navigate = useNavigate();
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
    const names = [...new Set(data.map((r) => r.traineeName))];
    return [{ value: 'all', label: 'All Trainees' }, ...names.map((n) => ({ value: n, label: n }))];
  }, [data]);

  const [traineeFilter, setTraineeFilter] = useState('all');

  const filteredData = useMemo(() => {
    let list = data;
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (traineeFilter !== 'all') {
      list = list.filter((r) => r.traineeName === traineeFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((r) => r.traineeName.toLowerCase().includes(q) || r.sessionName.toLowerCase().includes(q));
    }
    return list;
  }, [data, statusFilter, traineeFilter, search]);

  function scoreColor(s: number) {
    if (s >= 85) return 'var(--color-success)';
    if (s >= 75) return 'var(--color-warning)';
    return 'var(--color-danger)';
  }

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
              { value: 'pending', label: 'Pending' },
              { value: 'reviewed', label: 'Reviewed' },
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
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <th className="text-left py-2 pr-4 font-medium">Trainee</th>
                <th className="text-left py-2 pr-4 font-medium">Session</th>
                <th className="text-left py-2 pr-4 font-medium">Date</th>
                <th className="text-center py-2 pr-4 font-medium">Form</th>
                <th className="text-center py-2 pr-4 font-medium">Range</th>
                <th className="text-center py-2 pr-4 font-medium">Symmetry</th>
                <th className="text-center py-2 pr-4 font-medium">Total</th>
                <th className="text-center py-2 pr-4 font-medium">Status</th>
                <th className="text-right py-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((review) => (
                <tr key={review.id} className="border-b border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)]/50 transition-colors">
                  <td className="py-3 pr-4 text-[var(--color-text-primary)] font-medium">{review.traineeName}</td>
                  <td className="py-3 pr-4 text-[var(--color-text-secondary)]">{review.sessionName}</td>
                  <td className="py-3 pr-4 text-[var(--color-text-secondary)]">{review.date}</td>
                  <td className="py-3 pr-4 text-center"><span style={{ color: scoreColor(review.formScore) }}>{review.formScore}</span></td>
                  <td className="py-3 pr-4 text-center"><span style={{ color: scoreColor(review.rangeScore) }}>{review.rangeScore}</span></td>
                  <td className="py-3 pr-4 text-center"><span style={{ color: scoreColor(review.symmetryScore) }}>{review.symmetryScore}</span></td>
                  <td className="py-3 pr-4 text-center">
                    <span className="inline-flex items-center justify-center min-w-[2rem] px-1.5 py-0.5 rounded-md border text-sm font-medium" style={{ borderColor: scoreColor(review.totalScore), color: scoreColor(review.totalScore) }}>{review.totalScore}</span>
                  </td>
                  <td className="py-3 pr-4 text-center">
                    <Badge variant={review.status === 'reviewed' ? 'success' : 'warning'}>
                      {review.status === 'reviewed' ? 'Reviewed' : 'Pending'}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/supervisor/review/${review.id}`)}
                      data-announce={`Review ${review.sessionName} for ${review.traineeName} on ${review.date}`}
                    >
                      {review.status === 'reviewed' ? 'View' : 'Review'}
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredData.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[var(--color-text-muted)]">No reviews found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
