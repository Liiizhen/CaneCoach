import { useRef, useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Radio, Square, Volume2, Mic, MicOff, Camera as CameraIcon, CameraOff } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { getSession, startStream, stopStream } from '../../lib/placeholderService';
import { getTaskLabel, getStatusLabel, getStatusTone } from '../../utils/session';

export function LiveSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const frameTimerRef = useRef<number | null>(null);
  const inflightRef = useRef(false);
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();

  const [session, setSession] = useState<any>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [streamStatus, setStreamStatus] = useState('not started');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isAudioConnected, setIsAudioConnected] = useState(false);

  // Real-time cues pushed by the CV WebSocket while streaming.
  const [liveEvents, setLiveEvents] = useState<{ t: number; kind: string; cue: string }[]>([]);
  const [liveSignal, setLiveSignal] = useState('');

  const [feedback] = useState([
    {
      type: 'Design placeholder',
      spokenMessage: 'A little wider.',
      screenReaderMessage: 'Example cue for sweep width feedback.'
    },
    {
      type: 'Design placeholder',
      spokenMessage: 'Slow down.',
      screenReaderMessage: 'Example cue for sweep cadence feedback.'
    }
  ]);

  useEffect(() => {
    document.title = 'Live Session - DONUT';
    speak('Live session page');
    loadSession();
    // Camera is only opened while streaming (privacy): started in
    // handleStartStream, released in stopCamera on stop/disconnect/unmount.

    return () => {
      stopLiveStream();
      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }
      stopCamera();      // via ref — state here is a stale closure
    };
  }, [sessionId]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const loadSession = async () => {
    try {
      if (!sessionId) {
        setMessage('Session ID is missing');
        speak('Session ID is missing');
        return;
      }

      const data = await getSession(sessionId);
      setSession(data);
    } catch (err: any) {
      setMessage(err.message || 'Failed to load session');
      speak(err.message || 'Failed to load session');
      addNotification({ type: 'error', message: err.message || 'Failed to load session' });
    }
  };

  const initCamera = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');

      const physicalCamera = videoDevices.find(d => 
        !d.label.toLowerCase().includes('virtual') && 
        !d.label.toLowerCase().includes('huya')
      );

      const selectedDevice = physicalCamera || videoDevices[0];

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
      return s;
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
    return null;
  };

  const toggleMicrophone = useCallback(() => {
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = micMuted;
        setMicMuted(!micMuted);
        speak(micMuted ? 'Microphone unmuted' : 'Microphone muted');
      }
    }
  }, [stream, micMuted]);

  // ---- live CV stream: webcam JPEG frames -> backend models -> keypoints + cues ----

  const SWEEP_EDGES: [number, number][] = [[0, 1], [0, 2], [1, 3], [2, 3]]; // torso box
  const HAND_EDGES: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10],
    [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18],
    [18, 19], [19, 20], [0, 17]];

  const drawOverlay = (d: any) => {
    const canvas = overlayRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    canvas.width = video.clientWidth;
    canvas.height = video.clientHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const W = canvas.width, H = canvas.height;

    if (d.task === 'sweep' && d.kpts) {
      const kp = d.kpts as number[][];
      const ok = (i: number) => kp[i][2] >= 0.3;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff00ff';
      for (const [a, b] of SWEEP_EDGES) {
        if (ok(a) && ok(b)) {
          ctx.beginPath(); ctx.moveTo(kp[a][0] * W, kp[a][1] * H); ctx.lineTo(kp[b][0] * W, kp[b][1] * H); ctx.stroke();
        }
      }
      // pivot (wrist nearest grip, fallback grip) -> tip
      if (ok(6) && ok(7)) {
        const grip = kp[6], tip = kp[7];
        const wr = [4, 5].filter(ok).map((i) => kp[i]);
        const piv = wr.length
          ? wr.reduce((a, b) => (Math.hypot(a[0] - grip[0], a[1] - grip[1]) < Math.hypot(b[0] - grip[0], b[1] - grip[1]) ? a : b))
          : grip;
        ctx.strokeStyle = '#00ff00';
        ctx.beginPath(); ctx.moveTo(piv[0] * W, piv[1] * H); ctx.lineTo(tip[0] * W, tip[1] * H); ctx.stroke();
      }
      // 12-kpt schema: 0-3 torso, 4-5 wrists, 6 grip, 7 tip, 8-9 elbows, 10-11 shoulder edges
      const cols = ['#00c8ff', '#00c8ff', '#00c8ff', '#00c8ff', '#ffa500', '#ffa500', '#ffff00', '#ff3030',
                    '#ff00ff', '#ff00ff', '#00ff00', '#00ff00'];
      if (kp.length > 11 && kp[10][2] >= 0.3 && kp[11][2] >= 0.3) {
        ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(kp[10][0] * W, kp[10][1] * H); ctx.lineTo(kp[11][0] * W, kp[11][1] * H); ctx.stroke();
      }
      kp.forEach((p, i) => {
        if (p[2] >= 0.3) { ctx.fillStyle = cols[i] ?? '#ffffff'; ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, 5, 0, 7); ctx.fill(); }
      });
    } else if (d.task === 'hand' && d.lm) {
      const lm = d.lm as number[][];
      ctx.strokeStyle = '#00dc78'; ctx.lineWidth = 2;
      for (const [a, b] of HAND_EDGES) {
        ctx.beginPath(); ctx.moveTo(lm[a][0] * W, lm[a][1] * H); ctx.lineTo(lm[b][0] * W, lm[b][1] * H); ctx.stroke();
      }
      ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(lm[5][0] * W, lm[5][1] * H); ctx.lineTo(lm[17][0] * W, lm[17][1] * H); ctx.stroke();
      ctx.fillStyle = '#ff3030';
      lm.forEach((p) => { ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, 3, 0, 7); ctx.fill(); });
    }
  };

  const stopLiveStream = () => {
    if (frameTimerRef.current !== null) {
      window.clearInterval(frameTimerRef.current);
      frameTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    inflightRef.current = false;
    const ctx = overlayRef.current?.getContext('2d');
    if (ctx && overlayRef.current) ctx.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
  };

  const connectLiveStream = async () => {
    if (!sessionId) throw new Error('Session ID is missing');
    let token = '';
    try {
      token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || '';
    } catch { /* no token -> server closes with 4401 */ }

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/api/sessions/${sessionId}/stream/ws?token=${encodeURIComponent(token)}`);
    ws.binaryType = 'arraybuffer';
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('Live analysis connection failed'));
    });
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      inflightRef.current = false;
      try {
        const d = JSON.parse(ev.data);
        drawOverlay(d);
        if (d.task === 'sweep') setLiveSignal(d.angle != null ? `cane angle ${d.angle > 0 ? '+' : ''}${d.angle}°` : 'no detection');
        else setLiveSignal(d.roll != null ? `knuckle roll ${d.roll > 0 ? '+' : ''}${d.roll}°` : 'no hand detected');
        if (d.events?.length) {
          for (const e of d.events) {
            speak(e.cue);
            setLiveEvents((prev) => [{ t: e.t, kind: e.kind, cue: e.cue }, ...prev].slice(0, 8));
          }
        }
      } catch { /* ignore malformed frame result */ }
    };
    ws.onclose = () => {
      speak('Live analysis disconnected');
      addNotification({ type: 'warning', message: 'Live analysis disconnected' });
      setIsStreaming(false);
      setStreamStatus('not started');
      stopCamera();          // camera must not stay on when not streaming
    };

    // capture loop: send one ~480p JPEG at a time, wait for the result (backpressure)
    const capture = document.createElement('canvas');
    frameTimerRef.current = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2 || inflightRef.current || ws.readyState !== WebSocket.OPEN) return;
      const w = 480;
      const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
      capture.width = w; capture.height = h;
      capture.getContext('2d')?.drawImage(v, 0, 0, w, h);
      capture.toBlob((blob) => {
        if (blob && ws.readyState === WebSocket.OPEN) {
          inflightRef.current = true;
          blob.arrayBuffer().then((buf) => ws.send(buf));
        }
      }, 'image/jpeg', 0.7);
    }, 120);
  };

  const handleStartStream = async () => {
    if (!sessionId) {
      setMessage('Session ID is missing');
      speak('Session ID is missing');
      return;
    }

    setLoading(true);
    try {
      // camera opens ONLY here (and closes on stop/disconnect/unmount)
      if (!streamRef.current) {
        const s = await initCamera();
        if (!s) {
          throw new Error('Camera not available');
        }
      }

      await connectLiveStream();

      const result = await startStream(sessionId);
      setStreamStatus(result.status || 'streaming');
      setIsStreaming(true);
      
      const msg = result.message || 'Stream started';
      setMessage(msg);
      speak('Live practice started');
      addNotification({ type: 'success', message: 'Stream started successfully' });

    } catch (err: any) {
      setMessage(err.message || 'Unable to start stream');
      speak(err.message || 'Unable to start stream');
      addNotification({ type: 'error', message: err.message || 'Unable to start stream' });

      stopLiveStream();
      stopCamera();
    } finally {
      setLoading(false);
    }
  };

  const handleStopStream = async () => {
    if (!sessionId) {
      setMessage('Session ID is missing');
      speak('Session ID is missing');
      return;
    }

    setLoading(true);
    try {
      stopLiveStream();

      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }

      stopCamera();

      const result = await stopStream(sessionId);
      setSession(result);
      setStreamStatus('ended');
      setIsStreaming(false);
      setIsAudioConnected(false);
      
      speak('Session ended');
      addNotification({ type: 'success', message: 'Session ended successfully' });
      navigate('/trainee/dashboard');
    } catch (err: any) {
      setMessage(err.message || 'Failed to stop session');
      speak(err.message || 'Failed to stop session');
      addNotification({ type: 'error', message: err.message || 'Failed to stop session' });
    } finally {
      setLoading(false);
    }
  };

  const testCue = (text: string) => {
    speak(text);
    addNotification({ type: 'info', message: `Speaking: ${text}` });
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-6">
      <div className="flex-1 min-w-0">
        <Card padding="lg">
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Live Cane Practice</p>
                <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mt-1">
                  {session ? getTaskLabel(session.task_type) : 'Loading session…'}
                </h2>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                getStatusTone(streamStatus) === 'success' 
                  ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]' 
                  : 'bg-[var(--color-text-muted)]/10 text-[var(--color-text-muted)]'
              }`}>
                {getStatusLabel(streamStatus)}
              </span>
            </div>

            {cameraError ? (
              <div className="aspect-video bg-[var(--color-bg-tertiary)] rounded-[var(--radius-card)] flex flex-col items-center justify-center border-2 border-dashed border-[var(--color-danger)]">
                <CameraOff size={48} className="text-[var(--color-danger)] mb-3" />
                <p className="text-[var(--color-danger)] text-sm px-4 text-center">Camera access denied. Please grant permission and try again.</p>
                <Button 
                  variant="secondary" 
                  size="sm" 
                  className="mt-4"
                  onClick={initCamera}
                  data-announce="Retry camera access button"
                >
                  Try Again
                </Button>
              </div>
            ) : (
              <div className="relative aspect-video bg-black rounded-[var(--radius-card)] overflow-hidden">
                <audio ref={audioRef} autoPlay className="hidden" />
                
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                  aria-label="Camera preview"
                />

                {/* CV keypoint overlay drawn from live WebSocket results */}
                <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none" />

                {isStreaming && liveSignal && (
                  <div className="absolute bottom-4 left-4 bg-black/60 px-3 py-1.5 rounded-full">
                    <span className="text-sm font-medium text-white tabular-nums">{liveSignal}</span>
                  </div>
                )}

                {!isStreaming && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
                    <CameraIcon size={48} className="text-white/60 mb-3" />
                    <p className="text-white text-sm px-4 text-center">
                      Camera is off. Click "Start Stream" to turn it on and begin.
                    </p>
                  </div>
                )}
                
                {isStreaming && (
                  <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-full">
                    <span className="w-3 h-3 rounded-full bg-[var(--color-success)] animate-pulse" />
                    <span className="text-sm font-bold text-[var(--color-success)]">LIVE</span>
                  </div>
                )}

                {isAudioConnected && (
                  <div className="absolute top-4 right-4 flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-[var(--color-success)] animate-pulse" />
                    <span className="text-xs font-medium text-[var(--color-success)]">Audio</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <Button 
                  onClick={handleStartStream} 
                  disabled={loading || streamStatus === 'streaming' || streamStatus === 'ended' || cameraError}
                  loading={loading}
                  data-announce="Start Stream button"
                >
                  <Radio size={18} className="mr-2" />
                  Start Stream
                </Button>
                <Button 
                  variant="danger" 
                  onClick={handleStopStream}
                  disabled={loading || streamStatus === 'not started' || streamStatus === 'ended'}
                  loading={loading}
                  data-announce="Stop Session button"
                >
                  <Square size={18} className="mr-2" />
                  Stop Session
                </Button>
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleMicrophone}
                  disabled={!stream || !isStreaming}
                  aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                  data-announce={micMuted ? 'Unmute microphone button' : 'Mute microphone button'}
                  className={`p-2 rounded-full ${
                    micMuted 
                      ? 'text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10' 
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]'
                  } ${(!stream || !isStreaming) ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
                </button>
                <Button 
                  variant="secondary" 
                  onClick={() => navigate('/trainee/dashboard')}
                  data-announce="Back to Dashboard button"
                >
                  Back to Dashboard
                </Button>
              </div>
            </div>

            {message && (
              <div className={`p-3 rounded-[var(--radius-card)] text-sm ${
                message.includes('error') || message.includes('failed') || message.includes('Unable')
                  ? 'bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/20 text-[var(--color-danger)]'
                  : 'bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 text-[var(--color-text-primary)]'
              }`} role="alert" aria-live="polite">
                {message}
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="lg:w-80 flex-shrink-0">
        <Card padding="lg">
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Audio-first Feedback</p>
              <h2 id="feedback-title" className="text-lg font-semibold text-[var(--color-text-primary)] mt-1">Live Spoken Cues</h2>
              <p className="text-sm text-[var(--color-text-secondary)] mt-2">
                Cues below are generated in real time by the CV pipeline while you practise, and spoken aloud as they fire.
              </p>
            </div>

            {liveEvents.length > 0 && (
              <div className="flex flex-col gap-2" aria-live="polite">
                {liveEvents.map((e, i) => (
                  <div key={`${e.t}-${i}`} className="flex items-start gap-3 p-3 border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/5 rounded-[var(--radius-card)]">
                    <Volume2 size={16} className="text-[var(--color-primary)] shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-sm text-[var(--color-text-primary)]">{e.cue}</strong>
                      <span className="text-xs text-[var(--color-text-muted)]">{e.kind} · {e.t.toFixed(1)}s</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3">
              {feedback.map((item, index) => (
                <button
                  key={index}
                  onClick={() => testCue(item.spokenMessage)}
                  className="flex items-start gap-3 p-4 border border-[var(--color-border)] rounded-[var(--radius-card)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-all text-left group"
                  data-announce={`Play feedback: ${item.spokenMessage}`}
                  disabled={!isStreaming}
                >
                  <Volume2 size={18} className={`${isStreaming ? 'text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]/40'} shrink-0 mt-0.5`} />
                  <div>
                    <strong className={`block text-sm ${isStreaming ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)]'}`}>
                      {item.spokenMessage}
                    </strong>
                    <span className="text-xs text-[var(--color-text-secondary)]">{item.screenReaderMessage}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}