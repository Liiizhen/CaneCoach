import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Upload } from 'lucide-react';
import { Card } from '../../components/ui';
import { useSpeech } from '../../hooks/useSpeech';

export function RecordPage() {
  const navigate = useNavigate();
  const { speak } = useSpeech();

  useEffect(() => {
    document.title = 'Record or Upload - CaneCoach';
    speak('Record or Upload page');
  }, []);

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
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/trainee/record/live'); } }}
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
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/trainee/record/upload'); } }}
        >
          <Upload size={48} className="text-[var(--color-accent)]" />
          <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">Upload Existing Video</h3>
          <p className="text-sm text-[var(--color-text-secondary)]">MP4, MOV, or AVI · max 500 MB</p>
        </Card>
      </div>
    </div>
  );
}
