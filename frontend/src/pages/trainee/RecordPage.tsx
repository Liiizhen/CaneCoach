import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Camera, Upload, Calendar, ChevronRight, Filter } from 'lucide-react';
import { Card, Spinner, Select } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { fetchVideoAnalysisHistory } from '../../lib/placeholderService';
import { getUploadTaskLabel, getStatusLabel, getStatusTone, formatDate } from '../../utils/session';
import type { VideoAnalysisRecord } from '../../types';

export function RecordPage() {
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [videoHistory, setVideoHistory] = useState<VideoAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [taskFilter, setTaskFilter] = useState('all');

  useEffect(() => {
    document.title = 'Record or Upload - DONUT';
    speak('Record or Upload page');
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

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Record or Upload Video</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Choose how you want to capture your training session</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card
          padding="lg"
          className="flex flex-col items-center gap-4 text-center cursor-pointer hover:border-[var(--color-accent)] transition-colors"
          role="button"
          tabIndex={0}
          aria-label="Record with Camera"
          data-announce="Record with Camera option, Use your device camera to record in real time"
          onClick={() => navigate('/trainee/record/live')}
          onKeyDown={(e) => { if (e.key === 'Enter') navigate('/trainee/record/live'); }}
        >
          <Camera size={48} className="text-[var(--color-accent)]" />
          <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">Record with Camera</h3>
          <p className="text-sm text-[var(--color-text-secondary)]">Use your device camera to record in real time</p>
        </Card>
        <Card
          padding="lg"
          className="flex flex-col items-center gap-4 text-center cursor-pointer hover:border-[var(--color-accent)] transition-colors"
          role="button"
          tabIndex={0}
          aria-label="Upload Existing Video"
          data-announce="Upload Existing Video option, Upload a pre-recorded video file for analysis, Supports MP4, MOV, and AVI · Max file size: 500 MB"
          onClick={() => navigate('/trainee/record/upload')}
          onKeyDown={(e) => { if (e.key === 'Enter') navigate('/trainee/record/upload'); }}
        >
          <Upload size={48} className="text-[var(--color-accent)]" />
          <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">Upload Existing Video</h3>
          <p className="text-sm text-[var(--color-text-secondary)]">MP4, MOV, or AVI · max 500 MB</p>
        </Card>
      </div>

      {/* ── Video Analysis History ── */}
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] tracking-wider">Video Analysis History</h2>
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--color-text-muted)] shrink-0" />
            <Select
              options={taskOptions}
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              className="w-44"
            />
          </div>
        </div>
        {loading ? (
          <Spinner size="sm" label="Loading history" />
        ) : (
          <div className="flex flex-col gap-2">
            {filteredHistory.map((record) => (
              <Link
                key={record.id}
                to={`/trainee/results/${record.id}`}
                className="flex items-center gap-4 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all group"
                data-announce={`${record.sessionName}: ${getUploadTaskLabel(record.taskType)}`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <strong className="text-[var(--color-text-primary)]">
                      {record.sessionName}
                    </strong>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusTone(record.status) === 'success'
                        ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                        : getStatusTone(record.status) === 'warning'
                          ? 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
                          : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
                    }`}>
                      {getStatusLabel(record.status)}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} />
                      {formatDate(record.date)}
                    </span>
                    <span>{getUploadTaskLabel(record.taskType)}</span>
                    {record.coachName && <span>{record.coachName}</span>}
                  </div>
                </div>
                <ChevronRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0" />
              </Link>
            ))}
            {filteredHistory.length === 0 && (
              <p className="text-center text-[var(--color-text-muted)] py-8">No video analysis records found.</p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
