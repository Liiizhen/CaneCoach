import { useState, useRef, useCallback, useEffect, type ReactNode } from 'react';
import { ArrowLeft, Play, Pause, SkipBack, SkipForward, MessageSquare, CheckCircle, AlertTriangle, Info, Trash2, Pencil, ChevronUp, ChevronDown } from 'lucide-react';
import { Button, Card } from '../ui';
import type { VideoAnnotation } from '../../types';

const typeColors: Record<string, { bg: string; text: string; dot: string }> = {
  positive: { bg: 'bg-[var(--color-success)]/20', text: 'text-[var(--color-success)]', dot: 'var(--color-success)' },
  warning: { bg: 'bg-[var(--color-warning)]/20', text: 'text-[var(--color-warning)]', dot: 'var(--color-warning)' },
  info: { bg: 'bg-[#3B82F6]/20', text: 'text-[#3B82F6]', dot: '#3B82F6' },
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

interface VideoReviewProps {
  videoSrc: string;
  athleteName: string;
  sessionName: string;
  date: string;
  coachName?: string;
  initialAnnotations?: VideoAnnotation[];
  onBack?: () => void;
  canAnnotate?: boolean;                       // supervisors add/delete notes; trainees read only
  onAddNote?: (t_ms: number, kind: string, text: string) => Promise<VideoAnnotation | null>;
  onDeleteNote?: (annotationId: number) => void;
  onDeleteEvent?: (eventId: number) => void;   // curate away AI cues
  onEditNote?: (annotationId: number, kind: string, text: string) => Promise<void> | void;
  onEditEvent?: (eventId: number, text: string) => Promise<void> | void;
}

export function VideoReview({ videoSrc, athleteName, sessionName, date, coachName = 'Coach', initialAnnotations = [], onBack, canAnnotate = false, onAddNote, onDeleteNote, onDeleteEvent, onEditNote, onEditEvent }: VideoReviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(28);
  const [annotations, setAnnotations] = useState<VideoAnnotation[]>(initialAnnotations);
  useEffect(() => { setAnnotations(initialAnnotations); }, [initialAnnotations]);
  const [noteType, setNoteType] = useState<'positive' | 'warning' | 'info'>('positive');
  const [noteText, setNoteText] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedAnnotation, setSelectedAnnotation] = useState<VideoAnnotation | null>(null);
  const annotListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedAnnotation || !annotListRef.current) return;
    const el = annotListRef.current.querySelector(`[data-ann-id="${selectedAnnotation.id}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedAnnotation]);

  useEffect(() => {
    if (annotations.length === 0) { setSelectedAnnotation(null); return; }
    const nearby = annotations
      .map((a) => ({ ann: a, dist: Math.abs(currentTime - a.timestampSeconds) }))
      .filter((d) => d.dist <= 2)
      .sort((a, b) => a.dist - b.dist);
    setSelectedAnnotation(nearby.length > 0 ? nearby[0].ann : null);
  }, [currentTime, annotations]);

  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (isPlaying) { videoRef.current.pause(); } else { videoRef.current.play(); }
    setIsPlaying(!isPlaying);
  }, [isPlaying]);

  const handleTimeUpdate = () => {
    if (!videoRef.current || isDragging) return;
    setCurrentTime(videoRef.current.currentTime);
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    if (!isFinite(v.duration)) {
      // Streamed MediaRecorder webm carries no duration header, so the browser
      // reports Infinity. Seek far past the end to force it to compute the real
      // duration, then rewind.
      const onSeeked = () => {
        v.removeEventListener('seeked', onSeeked);
        v.currentTime = 0;
        if (isFinite(v.duration)) setDuration(v.duration);
      };
      v.addEventListener('seeked', onSeeked);
      v.currentTime = 1e7;
      return;
    }
    setDuration(v.duration);
  };

  const seek = (time: number) => {
    if (!videoRef.current) return;
    const t = Math.max(0, Math.min(time, duration));
    videoRef.current.currentTime = t;
    setCurrentTime(t);
  };

  const getTimeFromEvent = (clientX: number) => {
    if (!progressBarRef.current || !duration) return 0;
    const rect = progressBarRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return pct * duration;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    seek(getTimeFromEvent(e.clientX));
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsDragging(true);
    seek(getTimeFromEvent(e.touches[0].clientX));
  };

  const handleScrubberKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); seek(currentTime - 1); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); seek(currentTime + 1); }
    else if (e.key === 'PageDown') { e.preventDefault(); seek(currentTime - 5); }
    else if (e.key === 'PageUp') { e.preventDefault(); seek(currentTime + 5); }
    else if (e.key === 'Home') { e.preventDefault(); seek(0); }
    else if (e.key === 'End') { e.preventDefault(); seek(duration); }
  };

  useEffect(() => {
    if (!isDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      seek(getTimeFromEvent(e.clientX));
    };
    const handleTouchMove = (e: TouchEvent) => {
      seek(getTimeFromEvent(e.touches[0].clientX));
    };
    const handleUp = () => {
      setIsDragging(false);
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('touchmove', handleTouchMove);
    document.addEventListener('mouseup', handleUp);
    document.addEventListener('touchend', handleUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('mouseup', handleUp);
      document.removeEventListener('touchend', handleUp);
    };
  }, [isDragging, duration]);

  const seekToAnnotation = (ann: VideoAnnotation) => {
    seek(ann.timestampSeconds);
    videoRef.current?.play();
    setIsPlaying(true);
  };

  const handleSaveNote = async () => {
    if (!noteText.trim()) return;
    const ts = formatTime(currentTime);
    let newNote: VideoAnnotation = {
      id: `ann-${Date.now()}`,
      timestamp: ts,
      timestampSeconds: Math.floor(currentTime),
      text: noteText.trim(),
      coach: coachName,
      type: noteType,
    };
    if (onAddNote) {
      const saved = await onAddNote(Math.floor(currentTime * 1000), noteType, noteText.trim());
      if (saved) newNote = saved;   // persisted id so it survives refresh / reaches the trainee
    }
    setAnnotations([...annotations, newNote]);
    setNoteText('');
    setNoteType('positive');
  };

  const [listUp, setListUp] = useState(false);
  const [listDown, setListDown] = useState(false);

  const updateListArrows = () => {
    const el = annotListRef.current;
    if (!el) return;
    setListUp(el.scrollTop > 4);
    setListDown(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  };
  useEffect(() => { updateListArrows(); }, [annotations]);

  const scrollList = (dir: number) => {
    annotListRef.current?.scrollBy({ top: dir * (annotListRef.current.clientHeight * 0.8), behavior: 'smooth' });
  };

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editType, setEditType] = useState<'positive' | 'warning' | 'info'>('info');

  const startEdit = (ann: VideoAnnotation) => {
    setEditingId(ann.id);
    setEditText(ann.text);
    setEditType(ann.type);
  };

  const saveEdit = async () => {
    if (editingId == null || !editText.trim()) return;
    const id = editingId;
    if (id.startsWith('note-')) {
      await onEditNote?.(Number(id.slice(5)), editType, editText.trim());
      setAnnotations(annotations.map((a) => a.id === id ? { ...a, text: editText.trim(), type: editType } : a));
    } else if (id.startsWith('ev-')) {
      await onEditEvent?.(Number(id.slice(3)), editText.trim());
      setAnnotations(annotations.map((a) => a.id === id ? { ...a, text: editText.trim() } : a));
    }
    setEditingId(null);
  };

  const handleDeleteAnnotation = (id: string) => {
    if (id.startsWith('note-')) onDeleteNote?.(Number(id.slice(5)));
    if (id.startsWith('ev-')) onDeleteEvent?.(Number(id.slice(3)));
    setAnnotations(annotations.filter((a) => a.id !== id));
  };

  const handleCancel = () => {
    setNoteText('');
    setNoteType('positive');
    setShowNote(false);
  };

  const typeIcons: Record<string, ReactNode> = {
    positive: <CheckCircle size={14} />,
    warning: <AlertTriangle size={14} />,
    info: <Info size={14} />,
  };

  const progressPct = duration ? (currentTime / duration) * 100 : 0;

  const annotCardColors: Record<string, { bg: string; text: string }> = {
    positive: { bg: 'rgba(34,197,94,0.15)', text: '#16a34a' },
    warning: { bg: 'rgba(234,179,8,0.15)', text: '#ca8a04' },
    info: { bg: 'rgba(59,130,246,0.15)', text: '#2563eb' },
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        {onBack && (
          <button onClick={onBack} aria-label="Go back" data-announce="Go back button" className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] p-1">
            <ArrowLeft size={22} />
          </button>
        )}
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Video Review</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{athleteName} · {sessionName} · {date}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="flex flex-col gap-4">
          <div className="relative bg-black rounded-[var(--radius-card)] overflow-hidden">
            <video
              ref={videoRef}
              src={videoSrc}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onEnded={() => setIsPlaying(false)}
              onClick={togglePlay}
              className="w-full h-[470px] aspect-video object-contain cursor-pointer"
              aria-label="Video review player"
            />
            {selectedAnnotation && (() => {
              const ann = selectedAnnotation;
              const c = annotCardColors[ann.type] || annotCardColors.info;
              return (
                <div
                  className="absolute bottom-0 left-0 right-0 p-3 flex items-start gap-3 cursor-pointer"
                  style={{ background: `linear-gradient(to top, ${c.bg.replace('0.15', '0.95')}, ${c.bg.replace('0.15', '0.2')})` }}
                  onClick={() => setSelectedAnnotation(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                      e.preventDefault();
                      setSelectedAnnotation(null);
                    }
                  }}
                  data-announce={`Note from ${ann.coach} at ${ann.timestamp}: ${ann.text}. Press Enter to dismiss.`}
                  role="alert"
                  tabIndex={0}
                >
                  <div className="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style={{ backgroundColor: c.text }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-white drop-shadow-sm" style={{ color: c.text }}>{ann.timestamp}</span>
                      <span className="text-xs text-white/70">{ann.coach}</span>
                      <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-black/40 text-white">{ann.type}</span>
                    </div>
                    <p className="text-sm text-white mt-1 drop-shadow-sm">{ann.text}</p>
                  </div>
                </div>
              );
            })()}
          </div>

          <Card padding="md">
            <div className="flex flex-col gap-3">
              <div
                ref={progressBarRef}
                onMouseDown={handleMouseDown}
                onTouchStart={handleTouchStart}
                onKeyDown={handleScrubberKeyDown}
                role="slider"
                tabIndex={0}
                aria-label="Video position"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
                className="relative h-5 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
              >
                <div className="absolute inset-0 flex items-center pointer-events-none">
                  <div className="w-full h-1.5 bg-[var(--color-bg-tertiary)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--color-accent)] rounded-full transition-all duration-100" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>
                {annotations.map((ann) => (
                  <div
                    key={ann.id}
                    className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-black/40 pointer-events-none"
                    style={{ left: `${(ann.timestampSeconds / (duration || 1)) * 100}%`, backgroundColor: typeColors[ann.type].dot }}
                    title={ann.text}
                  />
                ))}
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white rounded-full shadow pointer-events-none"
                  style={{ left: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button onClick={() => seek(currentTime - 5)} aria-label="Rewind 5 seconds" className="text-[var(--color-text-primary)] hover:text-[var(--color-accent)] p-1.5">
                    <SkipBack size={18} />
                  </button>
                  <button onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'} className="text-[var(--color-text-primary)] hover:text-[var(--color-accent)] p-1.5">
                    {isPlaying ? <Pause size={22} /> : <Play size={22} />}
                  </button>
                  <button onClick={() => seek(currentTime + 5)} aria-label="Forward 5 seconds" className="text-[var(--color-text-primary)] hover:text-[var(--color-accent)] p-1.5">
                    <SkipForward size={18} />
                  </button>
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">{formatTime(currentTime)} / {formatTime(duration)}</span>
                {canAnnotate && (
                <button onClick={() => setShowNote(!showNote)} data-announce={`${showNote ? 'Close' : 'Open'} add note panel at ${formatTime(currentTime)}`} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-button)] text-xs font-medium transition-all ${showNote ? 'bg-[var(--color-accent)] text-white' : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}>
                  <MessageSquare size={14} />
                  Add Note at {formatTime(currentTime)}
                </button>
                )}
              </div>
            </div>
          </Card>

          {canAnnotate && showNote && (
            <Card padding="lg">
              <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
                ADDING NOTE AT {formatTime(currentTime)}
              </p>
              <div className="flex gap-2 mb-3">
                {(['positive', 'warning', 'info'] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => setNoteType(type)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-button)] text-xs font-medium transition-all ${
                      noteType === type
                        ? `${typeColors[type].bg} ${typeColors[type].text}`
                        : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
                    }`}
                    style={noteType === type ? { outline: `1.5px solid ${typeColors[type].dot}`, outlineOffset: -1 } : undefined}
                    data-announce={`${type} note type ${noteType === type ? 'selected' : 'not selected'}`}
                  >
                    {typeIcons[type]}
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Enter coaching note..."
                className="w-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-[var(--radius-card)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] resize-none"
                rows={3}
                aria-label="Coaching note input"
              />
              <div className="flex gap-3 mt-3">
                <Button size="sm" onClick={handleSaveNote} disabled={!noteText.trim()} data-announce="Save Note button">Save Note</Button>
                <Button variant="secondary" size="sm" onClick={handleCancel} data-announce="Cancel button">Cancel</Button>
              </div>
            </Card>
          )}
        </div>

        <Card padding="none" className="relative flex flex-col max-h-[80vh]">
          <div className="flex items-center justify-between px-6 pt-6 pb-3 shrink-0">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">ANNOTATIONS</h2>
            <span className="text-xs text-[var(--color-text-muted)]">({annotations.length})</span>
          </div>
          {listUp && (
            <button onClick={() => scrollList(-1)} aria-label="Scroll annotations up" data-announce="Scroll annotations up button"
              className="absolute top-12 right-2 z-10 p-1.5 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)] shadow">
              <ChevronUp size={16} />
            </button>
          )}
          {listDown && (
            <button onClick={() => scrollList(1)} aria-label="Scroll annotations down" data-announce="Scroll annotations down button"
              className="absolute bottom-2 right-2 z-10 p-1.5 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)] shadow">
              <ChevronDown size={16} />
            </button>
          )}
          <div ref={annotListRef} onScroll={updateListArrows} className="flex-1 overflow-y-auto px-6 pb-6 min-h-0 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[var(--color-bg-tertiary)] [&::-webkit-scrollbar-track]:bg-transparent">
            {annotations.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)] text-center py-4">No annotations yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {[...annotations].sort((a, b) => a.timestampSeconds - b.timestampSeconds).map((ann) => {
                  const isActive = selectedAnnotation?.id === ann.id;
                  const col = typeColors[ann.type].dot;
                  return (
                    <div key={ann.id} data-ann-id={ann.id} className="border border-[var(--color-border)] rounded-[var(--radius-card)] p-3 flex items-start gap-3" style={isActive ? { backgroundColor: `${(annotCardColors[ann.type] || annotCardColors.info).text}1A` } : undefined}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => seekToAnnotation(ann)}
                            className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[var(--color-bg-tertiary)] hover:opacity-80"
                            style={{ color: col }}
                            aria-label={`Jump to ${ann.timestamp}`}
                            data-announce={`Jump to ${ann.timestamp} in video`}
                          >
                            {ann.timestamp}
                          </button>
                          {canAnnotate && (
                          <button
                            onClick={() => startEdit(ann)}
                            className="ml-auto text-[var(--color-text-muted)] hover:text-[var(--color-accent)] p-1"
                            aria-label={`Edit note at ${ann.timestamp}`}
                            data-announce={`Edit note at ${ann.timestamp}`}
                          >
                            <Pencil size={14} />
                          </button>
                          )}
                          {canAnnotate && (
                          <button
                            onClick={() => handleDeleteAnnotation(ann.id)}
                            className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] p-1"
                            aria-label={`Delete annotation at ${ann.timestamp}`}
                            data-announce={`Delete annotation at ${ann.timestamp}`}
                          >
                            <Trash2 size={14} />
                          </button>
                          )}
                        </div>
                        {editingId === ann.id ? (
                          <div className="mt-2 flex flex-col gap-2">
                            {editingId?.startsWith('note-') && (
                            <div className="flex gap-1.5">
                              {(['positive', 'warning', 'info'] as const).map((type) => (
                                <button
                                  key={type}
                                  onClick={() => setEditType(type)}
                                  className={`px-2 py-0.5 rounded text-xs font-medium ${editType === type ? `${typeColors[type].bg} ${typeColors[type].text}` : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-muted)]'}`}
                                  data-announce={`${type} note type`}
                                >
                                  {type}
                                </button>
                              ))}
                            </div>
                            )}
                            <textarea
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              rows={2}
                              className="w-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded px-2 py-1.5 text-sm text-[var(--color-text-primary)] resize-none"
                              aria-label="Edit note text"
                            />
                            <div className="flex gap-2">
                              <Button size="sm" onClick={saveEdit} disabled={!editText.trim()} data-announce="Save note edit button">Save</Button>
                              <Button size="sm" variant="secondary" onClick={() => setEditingId(null)} data-announce="Cancel note edit button">Cancel</Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="text-sm text-[var(--color-text-primary)] mt-1">{ann.text}</p>
                            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{ann.coach}</p>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
