import { useRef, useState, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize, SkipBack, SkipForward } from 'lucide-react';

interface VideoPlayerProps {
  src: string;
  onTimeUpdate?: (time: number) => void;
  className?: string;
}

export function VideoPlayer({ src, onTimeUpdate, className = '' }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setIsPlaying(!isPlaying);
  }, [isPlaying]);

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const t = videoRef.current.currentTime;
    setCurrentTime(t);
    onTimeUpdate?.(t);
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) setDuration(videoRef.current.duration);
  };

  const seek = (time: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, Math.min(time, duration));
  };

  const changeRate = () => {
    const rates = [0.5, 1, 1.5, 2];
    const idx = rates.indexOf(playbackRate);
    const next = rates[(idx + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`relative bg-black rounded-[var(--radius-card)] overflow-hidden ${className}`}>
      <video
        ref={videoRef}
        src={src}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => setIsPlaying(false)}
        className="w-full aspect-video object-contain"
        aria-label="Video player"
      />
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-8">
        <div className="flex items-center gap-2 mb-2">
          <input
            type="range"
            min={0}
            max={duration || 0}
            value={currentTime}
            onChange={(e) => seek(Number(e.target.value))}
            className="flex-1 h-1 accent-[var(--color-accent)] cursor-pointer"
            aria-label="Video progress"
          />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={() => seek(currentTime - 5)} aria-label="Rewind 5 seconds" className="text-white hover:text-[var(--color-accent)] p-1">
              <SkipBack size={18} />
            </button>
            <button onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'} className="text-white hover:text-[var(--color-accent)] p-1">
              {isPlaying ? <Pause size={22} /> : <Play size={22} />}
            </button>
            <button onClick={() => seek(currentTime + 5)} aria-label="Forward 5 seconds" className="text-white hover:text-[var(--color-accent)] p-1">
              <SkipForward size={18} />
            </button>
            <button onClick={toggleMute} aria-label={isMuted ? 'Unmute' : 'Mute'} className="text-white hover:text-[var(--color-accent)] p-1">
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <span className="text-xs text-white/80">{formatTime(currentTime)} / {formatTime(duration)}</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={changeRate} aria-label={`Playback speed ${playbackRate}x`} className="text-xs text-white hover:text-[var(--color-accent)] px-2 py-0.5 border border-white/30 rounded">
              {playbackRate}x
            </button>
            <button onClick={() => videoRef.current?.requestFullscreen()} aria-label="Fullscreen" className="text-white hover:text-[var(--color-accent)] p-1">
              <Maximize size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
