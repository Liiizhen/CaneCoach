import { useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, Camera as CameraIcon, CameraOff } from 'lucide-react';
import { Button, Card, ProgressBar } from '../../components/ui';
import { useRecordingStore } from '../../stores/recordingStore';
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

export function RecordLivePage() {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);

  const { isRecording, duration, startRecording, stopRecording, tick, setVideoBlob, reset } = useRecordingStore();
  const { setResult, setFile, setSessionId } = useUploadStore();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'analyzing'>('idle');
  const [guidingText] = useState('Make sure you are in a well-lit area. Position yourself so your full body is visible in the frame. Ensure the background is clear of obstacles.');
  const [taskType, setTaskType] = useState<string>('sweep');

  useEffect(() => {
    document.title = 'Record - CaneCoach';
    speak('Record page');
    initCamera();
    return () => {
      cancelledRef.current = true;
      // stop the recorder BEFORE the tracks, otherwise onstop fires an unwanted upload
      if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
      stopCamera();      // via ref — `stream` state here is a stale closure
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const initCamera = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      // console.log('Available cameras:', videoDevices);

      const physicalCamera = videoDevices.find(d => 
        !d.label.toLowerCase().includes('virtual') && 
        !d.label.toLowerCase().includes('huya')
      );

      const selectedDevice = physicalCamera || videoDevices[0];
      // console.log('Using camera:', selectedDevice?.label);

      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: selectedDevice?.deviceId ? { exact: selectedDevice.deviceId } : undefined,
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: true
      });

      streamRef.current = s;
      setStream(s);
      setCameraError(false);
      if (videoRef.current) {
        videoRef.current.srcObject = s;
      }
    } catch (err: any) {
      console.error('Camera error details:', err);
      console.error('Error name:', err.name);
      console.error('Error message:', err.message);
      setCameraError(true);
      let errorMessage = 'Camera access denied. ';
      if (err.name === 'NotAllowedError') {
        errorMessage += 'Please grant camera permission in your browser settings.';
      } else if (err.name === 'NotFoundError') {
        errorMessage += 'No camera device found. Please connect a camera.';
      } else if (err.name === 'NotReadableError') {
        errorMessage += 'Camera is in use by another application or having hardware issues.';
      } else {
        errorMessage += 'Please grant permission and try again.';
      }
      speak(errorMessage);
      addNotification({
        type: 'error',
        message: errorMessage
      });
    }
  };

  const handleStartRecording = useCallback(() => {
    if (!stream) return;
    cancelledRef.current = false;
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = async () => {
      if (cancelledRef.current) return;   // Cancel/unmount stopped the recorder — no upload
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const file = new File([blob], 'recording.webm', { type: 'video/webm' });
      stopCamera();      // preview is over; don't hold the camera through upload
      setVideoBlob(blob);
      setPhase('uploading');
      setUploadProgress(0);
      let analysisTimer: ReturnType<typeof setInterval> | null = null;
      try {
        const est = Math.max(8, (await videoDuration(file)) * (taskType === 'hand' ? 4 : 1.5) + 5);
        const result = await uploadVideo(file, (pct) => {
          setUploadProgress(Math.round(pct * 0.3));
          if (pct >= 100 && !analysisTimer) {
            setPhase('analyzing');
            const startTime = Date.now();
            analysisTimer = setInterval(() => {
              const t = (Date.now() - startTime) / 1000;
              setUploadProgress(Math.round(30 + 65 * (1 - Math.exp(-t / (est * 0.6)))));
            }, 300);
          }
        }, taskType);
        setUploadProgress(100);
        const videoUrl = result.video_url ?? URL.createObjectURL(blob);
        setResult(result.events, videoUrl, result.task_type);
        setSessionId(result.session_id ?? null);
        setFile(file);
        setPhase('idle');
        speak('Recording stopped');
        addNotification({ type: 'success', message: 'Upload completed' });
        navigate('/trainee/analysis');
      } catch (err: any) {
        const msg = err?.message || 'Upload failed. Please try again.';
        setPhase('idle');
        setUploadProgress(0);
        reset();
        initCamera();      // camera was released before the upload; bring the preview back
        speak(msg);
        addNotification({ type: 'error', message: msg });
      } finally {
        if (analysisTimer) clearInterval(analysisTimer);
      }
    };
    recorder.start();
    startRecording();
    timerRef.current = setInterval(() => tick(), 1000);
    speak('Recording started');
  }, [stream, taskType]);

  const handleStopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    stopRecording();
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Record Training Session</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Record your session using your camera</p>
      </div>
      {!isRecording && phase === 'idle' && (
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
      )}
      {cameraError ? (
        <Card padding="lg" className="text-center">
          <CameraOff size={48} className="mx-auto text-[var(--color-danger)] mb-3" />
          <p className="text-[var(--color-danger)]">Camera access denied. Please grant permission and try again.</p>
          <Button className="mt-4" onClick={initCamera} data-announce="Try Again button, Retry camera access">Try Again</Button>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="relative bg-black aspect-video">
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" aria-label="Camera preview" />
            {!isRecording && phase === 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40">
                <p className="text-white text-sm px-4 text-center mb-3">{guidingText}</p>
                <Button variant="secondary" size="sm" onClick={() => speak(guidingText)} data-announce="Play Guidance Audio button">Play Guidance Audio</Button>
              </div>
            )}
            {isRecording && (
              <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-full">
                <span className="w-3 h-3 rounded-full bg-[var(--color-danger)] animate-pulse" />
                <span className="text-sm font-bold text-[var(--color-danger)]">REC</span>
                <span className="text-sm text-white">{formatTime(duration)}</span>
              </div>
            )}
            {phase !== 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                <p className="text-white text-sm mb-2">{phase === 'uploading' ? 'Uploading...' : 'Analyzing...'}</p>
                <ProgressBar progress={uploadProgress} className="w-64" />
              </div>
            )}
          </div>
          <div className="flex items-center justify-center gap-4 p-4 bg-[var(--color-bg-secondary)]">
            <button
              onClick={() => { setMicMuted(!micMuted); stream?.getAudioTracks().forEach((t) => { t.enabled = micMuted; }); }}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              data-announce={micMuted ? 'Unmute microphone button' : 'Mute microphone button'}
              className={`p-2 rounded-full ${micMuted ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'} hover:bg-[var(--color-bg-tertiary)]`}
            >
              {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            {!isRecording ? (
              <button
                onClick={handleStartRecording}
                className="w-16 h-16 rounded-full bg-[var(--color-danger)] hover:opacity-90 flex items-center justify-center"
                aria-label="Start recording"
                data-announce="Start recording button"
              >
                <CameraIcon size={28} className="text-white" />
              </button>
            ) : (
              <button
                onClick={handleStopRecording}
                className="w-16 h-16 rounded-full bg-white hover:opacity-90 flex items-center justify-center"
                aria-label="Stop recording"
                data-announce="Stop recording button"
              >
                <div className="w-6 h-6 rounded bg-[var(--color-danger)]" />
              </button>
            )}
            <Button variant="ghost" onClick={() => { cancelledRef.current = true; if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop(); stopCamera(); reset(); navigate('/trainee/record'); }} data-announce="Cancel button, Go back to recording options">Cancel</Button>
          </div>
        </Card>
      )}
    </div>
  );
}