import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle } from 'lucide-react';
import { Button, Card, Spinner } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';
import { useUploadStore } from '../../stores/uploadStore';

export function AnalysisPage() {
  const navigate = useNavigate();
  const { speak } = useSpeech();
  const [phase, setPhase] = useState<'analyzing' | 'complete'>('analyzing');
  const sessionId = useUploadStore((s) => s.sessionId);

  useEffect(() => {
    document.title = 'Analyzing Session - CaneCoach';
    speak('Analyzing your session');
    const timer = setTimeout(() => {
      setPhase('complete');
      speak('Analysis complete');
      document.title = 'Analysis Complete - CaneCoach';
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="max-w-md mx-auto flex flex-col items-center justify-center gap-6 min-h-[60vh]">
      {phase === 'analyzing' ? (
        <Card padding="lg" className="w-full flex flex-col items-center gap-4 text-center">
          <Spinner size="lg" label="Analyzing your session" />
          <p className="text-lg font-medium text-[var(--color-text-primary)]">Analyzing Motion Data...</p>
          <p className="text-sm text-[var(--color-text-muted)]">CaneCoach is processing your video. This may take a moment.</p>
        </Card>
      ) : (
        <div className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 flex flex-col items-center gap-6 text-center shadow-xl">
          <CheckCircle size={56} className="text-[var(--color-success)]" />
          <div>
            <h2 className="text-xl font-bold text-[var(--color-text-primary)]">Analysis Complete</h2>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">Your session has been processed. View your detailed results below.</p>
          </div>
          <div className="flex flex-row gap-3 w-full">
            <Button fullWidth onClick={() => navigate(sessionId != null ? `/trainee/video-review/${sessionId}` : '/trainee/history', { state: { from: '/trainee/history' } })} data-announce="View Analysis Results button">
              View Analysis Results
            </Button>
            <Button fullWidth variant="secondary" onClick={() => navigate('/trainee/record')} data-announce="Record Another button">
              Record Another
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
