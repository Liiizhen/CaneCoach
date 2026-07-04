import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronRight, ChevronLeft, TrendingUp } from 'lucide-react';
import { Card, Button, Spinner } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchAllTrainees } from '../../lib/placeholderService';
import type { TraineeSummary } from '../../types';

const PAGE_SIZE = 10;

export function TraineesPage() {
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [data, setData] = useState<TraineeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = 'Trainees - DONUT Supervisor';
    speak('Trainees page');
    fetchAllTrainees().then((d) => {
      setData(d as unknown as TraineeSummary[]);
      setLoading(false);
    });
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return data;
    const q = search.toLowerCase();
    return data.filter((t) => t.name.toLowerCase().includes(q));
  }, [data, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [totalPages, page]);

  if (loading) return <Spinner size="lg" label="Loading trainees" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Trainees</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">All trainees overview</p>
      </div>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
        <input
          type="text"
          placeholder="Search trainees..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-full max-w-xs pl-9 pr-3 py-2 text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-colors"
          aria-label="Search trainees"
        />
      </div>
      <Card padding="lg">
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
              {paginated.map((trainee) => (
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
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[var(--color-text-muted)]">No trainees found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border)] mt-4">
            <span className="text-sm text-[var(--color-text-muted)]">
              Showing {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={16} />
              </Button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <Button
                  key={p}
                  variant={p === page ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setPage(p)}
                >
                  {p}
                </Button>
              ))}
              <Button variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                <ChevronRight size={16} />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
