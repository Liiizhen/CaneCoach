import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { VideoReview } from '../../components/video/VideoReview';
import { useSpeech } from '../../hooks/useSpeech';
import { useUploadStore, type FeedbackEvent } from '../../stores/uploadStore';
import type { VideoAnnotation } from '../../types';

const sampleAnnotations: VideoAnnotation[] = [
  { id: 'ann-1', timestamp: '00:03', timestampSeconds: 3, text: 'Good initial setup — feet hip-width apart, neutral spine.', coach: 'Coach Rivera', type: 'positive' },
  { id: 'ann-2', timestamp: '00:08', timestampSeconds: 8, text: 'Slight forward lean during descent — keep chest upright.', coach: 'Coach Rivera', type: 'warning' },
  { id: 'ann-3', timestamp: '00:14', timestampSeconds: 14, text: 'Depth is adequate but could go 2 inches lower for full ROM.', coach: 'Coach Rivera', type: 'info' },
  { id: 'ann-4', timestamp: '00:22', timestampSeconds: 22, text: 'Strong lockout at the top — good control throughout.', coach: 'Coach Rivera', type: 'positive' },
];

// speed/rhythm read as tempo hints (info); width/drift/roll are corrective (warning)
const INFO_KINDS = new Set(['speed', 'rhythm']);

function eventToAnnotation(e: FeedbackEvent, i: number): VideoAnnotation {
  const sec = e.t_ms / 1000;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(Math.floor(sec % 60)).padStart(2, '0');
  return {
    id: `ev-${i}`,
    timestamp: `${mm}:${ss}`,
    timestampSeconds: sec,
    text: e.cue.charAt(0).toUpperCase() + e.cue.slice(1),
    coach: 'CaneCoach AI',
    type: INFO_KINDS.has(e.kind) ? 'info' : 'warning',
  };
}

export function VideoReviewPage() {
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const { events, videoUrl } = useUploadStore();

  useEffect(() => {
    document.title = 'Video Review - DONUT';
    speak('Video Review page');
  }, []);

  // Real CV feedback from the uploaded clip; fall back to the demo sample.
  const annotations = events.length > 0 ? events.map(eventToAnnotation) : sampleAnnotations;

  return (
    <div>
      <VideoReview
        videoSrc={videoUrl ?? '/videos/pose_sam_sweep.mp4'}
        athleteName="Alex Chen"
        sessionName="Cane Sweep Technique"
        date="2026-06-11"
        initialAnnotations={annotations}
        onBack={() => navigate('/trainee/results/session-placeholder')}
      />
    </div>
  );
}
