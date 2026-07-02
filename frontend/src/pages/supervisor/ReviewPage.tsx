import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { VideoReview } from '../../components/video/VideoReview';
import { Spinner } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { useAuthStore } from '../../stores/authStore';
import { fetchSession } from '../../lib/placeholderService';
import type { Session } from '../../types';
import type { VideoAnnotation } from '../../types';

const sampleAnnotations: VideoAnnotation[] = [
  { id: 'ann-1', timestamp: '00:03', timestampSeconds: 3, text: 'Good initial setup — feet hip-width apart, neutral spine.', coach: 'Coach Rivera', type: 'positive' },
  { id: 'ann-2', timestamp: '00:08', timestampSeconds: 8, text: 'Slight forward lean during descent — keep chest upright.', coach: 'Coach Rivera', type: 'warning' },
  { id: 'ann-3', timestamp: '00:14', timestampSeconds: 14, text: 'Depth is adequate but could go 2 inches lower for full ROM.', coach: 'Coach Rivera', type: 'info' },
  { id: 'ann-4', timestamp: '00:22', timestampSeconds: 22, text: 'Strong lockout at the top — good control throughout.', coach: 'Coach Rivera', type: 'positive' },
];

export function ReviewPage() {
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId: string }>();
  const { speak } = useSpeech();
  const { user } = useAuthStore();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Review Session - DONUT';
    speak('Review Session page');
    if (sessionId) {
      fetchSession(sessionId).then((s) => {
        setSession(s as unknown as Session);
        setLoading(false);
      });
    }
  }, [sessionId]);

  if (loading || !session) return <Spinner size="lg" label="Loading session" />;

  return (
    <VideoReview
      // videoSrc="http://vjs.zencdn.net/v/oceans.mp4"
      videoSrc="/videos/pose_sam_sweep.mp4"
      athleteName={session.traineeName || 'Trainee'}
      sessionName={session.name}
      date={session.date}
      coachName={user?.full_name || 'Coach'}
      initialAnnotations={sampleAnnotations}
      onBack={() => navigate('/supervisor/dashboard')}
    />
  );
}
