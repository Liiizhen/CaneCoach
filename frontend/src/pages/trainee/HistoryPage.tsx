import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, Filter, Trash2 } from 'lucide-react';
import { Card, Spinner, Select, Modal, Button } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { useNotificationStore } from '../../stores/notificationStore';
import { fetchVideoAnalysisHistory, deleteSession } from '../../lib/placeholderService';
import { getUploadTaskLabel, formatDate, formatTime } from '../../utils/session';
import type { VideoAnalysisRecord } from '../../types';

export function HistoryPage() {
  const { speak } = useSpeech();
  const { addNotification } = useNotificationStore();
  const [videoHistory, setVideoHistory] = useState<VideoAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [taskFilter, setTaskFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'History - CaneCoach';
    speak('History page');
    fetchVideoAnalysisHistory().then((history) => {
      setVideoHistory(history as unknown as VideoAnalysisRecord[]);
      setLoading(false);
    });
  }, []);

  const taskOptions = useMemo(() => {
    if (!videoHistory.length) return [{ value: 'all', label: 'All Tasks' }];
    const names = Array.from(new Set(videoHistory.map((l) => l.taskType)));
    return [{ value: 'all', label: 'All Tasks' }, ...names.map((n) => ({ value: n, label: getUploadTaskLabel(n) }))];
  }, [videoHistory]);

  const filteredHistory = useMemo(() => {
    if (taskFilter === 'all') return videoHistory;
    return videoHistory.filter((l) => l.taskType === taskFilter);
  }, [videoHistory, taskFilter]);

  const token = (() => {
    try { return JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || ''; } catch { return ''; }
  })();

  const fmtDur = (ms?: number | null) => {
    if (!ms) return null;
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.preventDefault();          // the row is a Link — don't navigate
    e.stopPropagation();
    setPendingDelete(id);
    speak('Confirm record deletion');
  };

  const confirmDelete = async () => {
    if (pendingDelete == null) return;
    const id = pendingDelete;
    setPendingDelete(null);
    try {
      await deleteSession(id);
      setVideoHistory((prev) => prev.filter((x) => x.id !== id));
      speak('Record deleted');
      addNotification({ type: 'success', message: 'Record deleted' });
    } catch (err: any) {
      addNotification({ type: 'error', message: err.message || 'Failed to delete record' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">History</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">All your analysed practice sessions and uploads</p>
      </div>
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Video Analysis History</h2>
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
            <Select
              options={taskOptions}
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              aria-label="Filter by task"
              className="w-44"
            />
          </div>
        </div>
        {loading ? (
          <Spinner size="sm" label="Loading history" />
        ) : (
          <div className="flex flex-col gap-2">
            {filteredHistory.map((record) => (
              <div
                key={record.id}
                className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
              >
              <Link
                to={`/trainee/video-review/${record.id}`}
                state={{ from: '/trainee/history' }}
                className="flex flex-1 min-w-0 items-center gap-4"
                data-announce={`${getUploadTaskLabel(record.taskType)} on ${formatDate(record.date)}`}
              >
                <img
                  src={`/api/videos/${record.id}/thumb?token=${encodeURIComponent(token)}`}
                  alt=""
                  className="w-20 h-12 rounded object-cover bg-[var(--color-bg-tertiary)] shrink-0"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <strong className="text-[var(--color-text-primary)]">
                      {getUploadTaskLabel(record.taskType)}
                    </strong>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      record.source === 'upload'
                        ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                        : 'bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                    }`}>
                      {record.source === 'upload' ? 'Uploaded Analysis' : 'Live Practice'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      record.status === 'reviewed'
                        ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                        : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                    }`}>
                      {record.status === 'reviewed' ? 'Reviewed by supervisor' : 'Not reviewed yet'}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} />
                      {formatDate(record.date)} · {formatTime(record.date)}
                      {fmtDur((record as any).durationMs) && <> · {fmtDur((record as any).durationMs)}</>}
                    </span>
                    <span className="text-[var(--color-text-muted)]">
                      {(record as any).cueCount > 0 ? `${(record as any).cueCount} cues` : 'clean run'}
                    </span>
                    {record.coachName && <span>{record.coachName}</span>}
                  </div>
                </div>
                <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
              </Link>
                <button
                  onClick={(e) => handleDelete(e, record.id)}
                  aria-label={`Delete record ${record.id}`}
                  data-announce={`Delete record ${record.id} button`}
                  className="p-2 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors shrink-0"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
            {filteredHistory.length === 0 && (
              <p className="text-center text-[var(--color-text-muted)] py-8">No video analysis records found.</p>
            )}
          </div>
        )}
      </Card>
      <Modal isOpen={pendingDelete != null} onClose={() => setPendingDelete(null)} title="Delete record" size="sm">
        <p className="text-sm text-[var(--color-text-secondary)]">
          This will permanently remove this analysis record, its feedback history and the stored video. This cannot be undone.
        </p>
        <div className="flex gap-3 mt-5">
          <Button variant="secondary" fullWidth onClick={() => setPendingDelete(null)} data-announce="Cancel deletion button">Cancel</Button>
          <Button variant="danger" fullWidth onClick={confirmDelete} data-announce="Confirm deletion button">Delete</Button>
        </div>
      </Modal>
    </div>
  );
}
