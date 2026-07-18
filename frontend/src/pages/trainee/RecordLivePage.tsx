import { useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, Camera as CameraIcon, CameraOff } from 'lucide-react';
import { Button, Card, ProgressBar } from '../../components/ui';
import { useRecordingStore } from '../../stores/recordingStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { uploadVideo } from '../../lib/placeholderService';

export function RecordLivePage() {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const { isRecording, duration, startRecording, stopRecording, tick, setVideoBlob, reset } = useRecordingStore();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [guidingText] = useState('Make sure you are in a well-lit area. Position yourself so your full body is visible in the frame. Ensure the background is clear of obstacles.');

  useEffect(() => {
    document.title = 'Record - DONUT';
    speak('Record page');
    initCamera();
    return () => {
      // release the camera via ref — the state var here is a stale closure
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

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
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      setVideoBlob(blob);
      setIsUploading(true);
      await uploadVideo(new File([blob], 'recording.webm', { type: 'video/webm' }), 'sweep', (pct) => setUploadProgress(pct));
      setIsUploading(false);
      speak('Recording stopped');
      addNotification({ type: 'success', message: 'Upload completed' });
      navigate('/trainee/analysis');
    };
    recorder.start();
    startRecording();
    timerRef.current = setInterval(() => tick(), 1000);
    speak('Recording started');
  }, [stream]);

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
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Record Training Session</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Record your session using your camera</p>
      </div>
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
            {!isRecording && !isUploading && (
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
            {isUploading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                <p className="text-white text-sm mb-2">Uploading...</p>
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
            <Button variant="ghost" onClick={() => { reset(); navigate('/trainee/record'); }} data-announce="Cancel button, Go back to recording options">Cancel</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
