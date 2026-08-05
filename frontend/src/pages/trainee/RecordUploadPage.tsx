import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, FileUpload } from '../../components/ui';
import { useUploadStore } from '../../stores/uploadStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { uploadVideo } from '../../lib/placeholderService';


// duration-aware smooth progress: upload maps to 0-30%, analysis approaches
// 95% on an exponential curve scaled by the clip length (no stalls, no jumps)
const videoDuration = (file: File) => new Promise<number>((resolve) => {
  const v = document.createElement('video');
  v.preload = 'metadata';
  v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(v.duration || 30); };
  v.onerror = () => resolve(30);
  v.src = URL.createObjectURL(file);
});

export function RecordUploadPage() {
  const navigate = useNavigate();
  const { progress, status, selectedFile, setProgress, setStatus, setSelectedFile, setFile, setResult, setSessionId } = useUploadStore();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [error, setError] = useState('');
  const [taskType, setTaskType] = useState<string>('sweep');

  useEffect(() => {
    document.title = 'Upload Video - CaneCoach';
    speak('Upload Video page');
    // fresh visit = fresh picker: the store keeps the last upload for the
    // review page, but it must not pre-fill the drop zone here
    setSelectedFile(null);
    setProgress(0);
    setStatus('idle');
  }, []);

  const handleFileSelect = (file: File) => {
    setError('');
    if (!['video/mp4', 'video/quicktime', 'video/x-msvideo'].includes(file.type) && !file.name.match(/\.(mp4|mov|avi)$/i)) {
      setError('Invalid format. Please upload MP4, MOV, or AVI files.');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setError('File too large. Maximum size is 500MB.');
      return;
    }
    setSelectedFile(file);
    setFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setStatus('uploading');
    setProgress(0);
    setFile(null);
    let analysisTimer: ReturnType<typeof setInterval> | null = null;
    try {
      const est = Math.max(8, (await videoDuration(selectedFile)) * (taskType === 'hand' ? 4 : 1.5) + 5);
      const result = await uploadVideo(selectedFile, (pct) => {
        setProgress(Math.round(pct * 0.3));
        if (pct >= 100 && !analysisTimer) {
          setStatus('analyzing');
          const startTime = Date.now();
          analysisTimer = setInterval(() => {
            const t = (Date.now() - startTime) / 1000;
            setProgress(Math.round(30 + 65 * (1 - Math.exp(-t / (est * 0.6)))));
          }, 300);
        }
      }, taskType);
      if (analysisTimer) clearInterval(analysisTimer);
      setProgress(100);
      const videoUrl = result.video_url ?? URL.createObjectURL(selectedFile);
      setResult(result.events, videoUrl, result.task_type);
      setSessionId(result.session_id ?? null);
      setFile(selectedFile);
      setStatus('success');
      speak('Upload completed');
      addNotification({ type: 'success', message: 'Upload completed' });
      navigate('/trainee/analysis');
    } catch {
      if (analysisTimer) clearInterval(analysisTimer);
      setStatus('error');
      speak('Upload failed. Please try again.');
      addNotification({ type: 'error', message: 'Upload failed. Please try again.' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Upload Video</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Upload a pre-recorded training video for AI analysis</p>
      </div>
      <Card padding="lg">
        <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">Analysis Type</p>
        <div className="flex gap-4">
          <label className={`flex-1 flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${taskType === 'sweep' ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10' : 'border-[var(--color-border)] hover:border-[var(--color-text-secondary)]'}`}>
            <input type="radio" name="taskType" value="sweep" checked={taskType === 'sweep'} onChange={() => setTaskType('sweep')} className="accent-[var(--color-accent)]" />
            <div>
              <p className="text-sm font-medium text-[var(--color-text-primary)]">Sweep</p>
              <p className="text-xs text-[var(--color-text-secondary)]">Full-body cane swing analysis</p>
            </div>
          </label>
          <label className={`flex-1 flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${taskType === 'hand' ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10' : 'border-[var(--color-border)] hover:border-[var(--color-text-secondary)]'}`}>
            <input type="radio" name="taskType" value="hand" checked={taskType === 'hand'} onChange={() => setTaskType('hand')} className="accent-[var(--color-accent)]" />
            <div>
              <p className="text-sm font-medium text-[var(--color-text-primary)]">Hand</p>
              <p className="text-xs text-[var(--color-text-secondary)]">Grip and roll analysis</p>
            </div>
          </label>
        </div>
      </Card>
      <Card padding="lg">
        <FileUpload
          onFileSelect={handleFileSelect}
          onReject={(reason) => {
            setError(reason);
            speak(reason);
            addNotification({ type: 'error', message: reason });
          }}
          progress={progress}
          selectedFile={selectedFile}
          error={error}
        />
      </Card>
      <div className="flex gap-3">
        <Button fullWidth onClick={handleUpload} disabled={!selectedFile || status === 'uploading' || status === 'analyzing'} loading={status === 'uploading' || status === 'analyzing'} data-announce="Upload and Analyze button">
          {status === 'uploading' ? 'Uploading...' : status === 'analyzing' ? 'Analyzing...' : 'Upload and Analyze'}
        </Button>
        <Button variant="secondary" fullWidth onClick={() => navigate('/trainee/record')} data-announce="Back button, Return to recording options">Back</Button>
      </div>
    </div>
  );
}