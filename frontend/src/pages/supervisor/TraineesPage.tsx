import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Calendar, ChevronRight, ChevronLeft, Clock, UserPlus, UserMinus } from 'lucide-react';
import { Card, Button, Spinner, Modal, Input } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchAllTrainees, linkTrainee, unlinkTrainee } from '../../lib/placeholderService';
import { useNotificationStore } from '../../stores/notificationStore';
import type { TraineeSummary } from '../../types';
import { formatDate, formatTime } from '../../utils/session';

const PAGE_SIZE = 10;

export function TraineesPage() {
  const { speak } = useSpeech();
  const [data, setData] = useState<TraineeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [linkOpen, setLinkOpen] = useState(false);
  const [pendingUnlink, setPendingUnlink] = useState<TraineeSummary | null>(null);
  const [linkEmail, setLinkEmail] = useState('');
  const [linking, setLinking] = useState(false);
  const { addNotification } = useNotificationStore();

  const handleUnlink = (e: React.MouseEvent, trainee: TraineeSummary) => {
    e.preventDefault();          // the row is a Link — don't navigate
    e.stopPropagation();
    setPendingUnlink(trainee);
    speak('Confirm trainee removal');
  };

  const confirmUnlink = async () => {
    if (!pendingUnlink) return;
    const t = pendingUnlink;
    setPendingUnlink(null);
    try {
      await unlinkTrainee(t.id as unknown as number);
      setData((prev) => prev.filter((x) => x.id !== t.id));
      speak('Trainee removed');
      addNotification({ type: 'success', message: `${t.full_name} unlinked` });
    } catch (err: any) {
      addNotification({ type: 'error', message: err.response?.data?.detail || err.message || 'Failed to unlink trainee' });
    }
  };

  const submitLink = async () => {
    if (!linkEmail.trim()) return;
    setLinking(true);
    try {
      const t = await linkTrainee(linkEmail.trim());
      setLinkOpen(false);
      setLinkEmail('');
      speak(`${t.full_name} linked`);
      addNotification({ type: 'success', message: `${t.full_name} is now linked` });
      setLoading(true);
      fetchAllTrainees().then((d) => {
        setData(d as unknown as TraineeSummary[]);
        setLoading(false);
      });
    } catch (err: any) {
      const detail = err.response?.data?.detail || err.message || 'Failed to link trainee';
      addNotification({ type: 'error', message: detail });
    } finally {
      setLinking(false);
    }
  };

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
    return data.filter((t) => t.full_name.toLowerCase().includes(q));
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Trainees</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">All trainees overview</p>
        </div>
        <Button onClick={() => setLinkOpen(true)} data-announce="Link new trainee button">
          <UserPlus size={16} /> Link Trainee
        </Button>
      </div>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
        <input
          type="text"
          placeholder="Search trainees..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] transition-colors"
          aria-label="Search trainees"
        />
      </div>
      <Card padding="lg">
        <div className="flex flex-col gap-2">
          {paginated.map((trainee) => (
            <Link
              key={trainee.id}
              to={`/supervisor/trainee/${encodeURIComponent(trainee.full_name)}`}
              className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
              data-announce={`View details for ${trainee.full_name}`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <strong className="text-[var(--color-text-primary)]">
                    {trainee.full_name}
                  </strong>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${trainee.role === 'trainee'
                    ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]' : 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                    }`}>
                    {trainee.role}
                  </span>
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
                  {trainee.email && (
                    <span className="flex items-center gap-1">
                      {trainee.email}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={(e) => handleUnlink(e, trainee)}
                aria-label={`Remove ${trainee.full_name}`}
                data-announce={`Remove trainee ${trainee.full_name} button`}
                className="p-2 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
              >
                <UserMinus size={18} />
              </button>
              <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
            </Link>
          ))}
          {paginated.length === 0 && (
            <span className="text-center text-[var(--color-text-muted)]">No trainees found</span>
          )}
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
      <Modal isOpen={linkOpen} onClose={() => setLinkOpen(false)} title="Link a trainee" size="sm">
        <p className="text-sm text-[var(--color-text-secondary)] mb-3">
          Enter the email of an existing trainee account to link them to you.
        </p>
        <Input
          type="email"
          value={linkEmail}
          onChange={(e) => setLinkEmail(e.target.value)}
          placeholder="trainee@example.com"
          aria-label="Trainee email"
          onKeyDown={(e) => { if (e.key === 'Enter') submitLink(); }}
        />
        <div className="flex gap-3 mt-5">
          <Button variant="secondary" fullWidth onClick={() => setLinkOpen(false)} data-announce="Cancel linking button">Cancel</Button>
          <Button fullWidth onClick={submitLink} loading={linking} disabled={!linkEmail.trim()} data-announce="Confirm link trainee button">Link</Button>
        </div>
      </Modal>
      <Modal isOpen={pendingUnlink != null} onClose={() => setPendingUnlink(null)} title="Remove trainee" size="sm">
        <p className="text-sm text-[var(--color-text-secondary)]">
          Remove {pendingUnlink?.full_name} from your linked trainees? They keep their account
          and all their sessions — you just lose access until they are linked again.
        </p>
        <div className="flex gap-3 mt-5">
          <Button variant="secondary" fullWidth onClick={() => setPendingUnlink(null)} data-announce="Cancel removal button">Cancel</Button>
          <Button variant="danger" fullWidth onClick={confirmUnlink} data-announce="Confirm removal button">Remove</Button>
        </div>
      </Modal>
    </div>
  );
}
