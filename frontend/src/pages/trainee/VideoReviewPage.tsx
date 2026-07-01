import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { VideoReview } from '../../components/video/VideoReview';
import { useSpeech } from '../../hooks/useSpeech';
import type { VideoAnnotation } from '../../types';

const sampleAnnotations: VideoAnnotation[] = [
  { id: 'ann-1', timestamp: '00:03', timestampSeconds: 3, text: 'Good initial setup — feet hip-width apart, neutral spine.', coach: 'Coach Rivera', type: 'positive' },
  { id: 'ann-2', timestamp: '00:08', timestampSeconds: 8, text: 'Slight forward lean during descent — keep chest upright.', coach: 'Coach Rivera', type: 'warning' },
  { id: 'ann-3', timestamp: '00:14', timestampSeconds: 14, text: 'Depth is adequate but could go 2 inches lower for full ROM.', coach: 'Coach Rivera', type: 'info' },
  { id: 'ann-4', timestamp: '00:22', timestampSeconds: 22, text: 'Strong lockout at the top — good control throughout.', coach: 'Coach Rivera', type: 'positive' },
];

export function VideoReviewPage() {
  const navigate = useNavigate();
  const { speak } = useSpeech();

  useEffect(() => {
    document.title = 'Video Review - DONUT';
    speak('Video Review page');
  }, []);

  return (
    <div>
      <VideoReview
        // videoSrc="http://vjs.zencdn.net/v/oceans.mp4"
        videoSrc="/videos/pose_sam_sweep.mp4"
        athleteName="Alex Chen"
        sessionName="Deadlift Mechanics"
        date="2026-06-11"
        initialAnnotations={sampleAnnotations}
        onBack={() => navigate('/trainee/results/session-placeholder')}
      />
    </div>
  );
}
