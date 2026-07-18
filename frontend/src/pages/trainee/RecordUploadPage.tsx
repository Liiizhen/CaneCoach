import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, FileUpload } from '../../components/ui';
import { useUploadStore } from '../../stores/uploadStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { uploadVideo } from '../../lib/placeholderService';

export function RecordUploadPage() {
  const navigate = useNavigate();
  const { progress, status, selectedFile, setProgress, setStatus, setSelectedFile, setResult, reset } = useUploadStore();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [error, setError] = useState('');
  const [taskType, setTaskType] = useState('sweep');

  useEffect(() => {
    document.title = 'Upload Video - DONUT';
    speak('Upload Video page');
    return () => reset();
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
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setStatus('uploading');
    setProgress(0);
    try {
      const result = await uploadVideo(selectedFile, taskType, (pct) => setProgress(pct));
      // Keep the CV analysis result + a local object URL so the review page can
      // play the uploaded clip and overlay the real feedback events.
      setResult(result?.events ?? [], URL.createObjectURL(selectedFile), result?.task_type ?? 'sweep');
      setStatus('success');
      speak('Upload completed');
      addNotification({ type: 'success', message: 'Upload completed' });
      navigate('/trainee/analysis');
    } catch {
      setStatus('error');
      speak('Upload failed. Please try again.');
      addNotification({ type: 'error', message: 'Upload failed. Please try again.' });
    }
  };

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Upload Video</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Upload a pre-recorded training video for AI analysis</p>
      </div>
      <Card padding="lg">
        <FileUpload onFileSelect={handleFileSelect} progress={progress} selectedFile={selectedFile} error={error} />
        <div className="mt-4 flex items-center gap-4">
          <span className="text-sm text-[var(--color-text-secondary)]">Practice type:</span>
          {[['sweep', 'Sweep (full body)'], ['hand', 'Hand Roll (close-up)']].map(([v, label]) => (
            <label key={v} className="flex items-center gap-2 text-sm text-[var(--color-text-primary)] cursor-pointer">
              <input type="radio" name="taskType" value={v} checked={taskType === v} onChange={() => setTaskType(v)} />
              {label}
            </label>
          ))}
        </div>
      </Card>
      <div className="flex gap-3">
        <Button fullWidth onClick={handleUpload} disabled={!selectedFile || status === 'uploading'} loading={status === 'uploading'} data-announce="Upload and Analyze button">
          {status === 'uploading' ? 'Uploading...' : 'Upload and Analyze'}
        </Button>
        <Button variant="secondary" fullWidth onClick={() => navigate('/trainee/record')} data-announce="Back button, Return to recording options">Back</Button>
      </div>
    </div>
  );
}
