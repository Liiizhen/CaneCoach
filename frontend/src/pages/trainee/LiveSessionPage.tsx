import { useRef, useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Radio, Square, Volume2, Mic, MicOff, Camera as CameraIcon, CameraOff } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { getSession, createSession, startStream, stopStream, uploadSessionRecording } from '../../lib/placeholderService';
import { getTaskLabel, getStatusLabel, getStatusTone } from '../../utils/session';

export function LiveSessionPage() {
  // With a :sessionId param this is the classic live page; without one it is the
  // Practice tab: pick a task, and the session is only created on Start (so
  // abandoned visits leave no zombie sessions behind).
  const { sessionId: routeSessionId } = useParams();
  const sessionIdRef = useRef<string | null>(routeSessionId ?? null);
  const [taskType, setTaskType] = useState<'sweep' | 'hand'>('sweep');
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const drawRafRef = useRef<number | null>(null);
  const drawTimerRef = useRef<number | null>(null);
  const drawFnRef = useRef<(() => void) | null>(null);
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
  const [liveRoll, setLiveRoll] = useState<number | null>(null);   // hand mode gauge
  const ROLL_LIMIT = 45;   // matches NearGuidance R_BAD


  // A hidden tab never runs the animation frame the compositor queued, so the
  // recording would stop dead the moment the user switches window. Restart the
  // loop in timer mode on the way out, and back on rAF on the way in.
  useEffect(() => {
    const onVisibility = () => {
      if (!drawFnRef.current) return;
      if (drawRafRef.current != null) {
        cancelAnimationFrame(drawRafRef.current);
        drawRafRef.current = null;
      }
      if (drawTimerRef.current != null) {
        clearTimeout(drawTimerRef.current);
        drawTimerRef.current = null;
      }
      drawFnRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    document.title = routeSessionId ? 'Live Session - CaneCoach' : 'Practice - CaneCoach';
    speak(routeSessionId ? 'Live session page' : 'Practice page');
    if (routeSessionId) loadSession();
    // Camera is only opened while streaming (privacy): started in
    // handleStartStream, released in stopCamera on stop/disconnect/unmount.

    return () => {
      stopLiveStream();
      stopRecording();   // also cancels the compositor animation frame
      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }
      stopCamera();      // via ref — state here is a stale closure
    };
  }, [routeSessionId]);

  const stopRecording = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      if (drawRafRef.current != null) {
        cancelAnimationFrame(drawRafRef.current);
        drawRafRef.current = null;
      }
      if (drawTimerRef.current != null) {
        clearTimeout(drawTimerRef.current);
        drawTimerRef.current = null;
      }
      drawFnRef.current = null;
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (!rec || rec.state === 'inactive') { resolve(null); return; }
      rec.onstop = () => resolve(chunksRef.current.length ? new Blob(chunksRef.current, { type: 'video/webm' }) : null);
      rec.stop();
    });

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
      const data = await getSession(routeSessionId!);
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
          // 720p, not 480p: in hand mode the cane hand is a few dozen pixels
          // across at 480p and the landmark model simply cannot see it. The
          // sweep view captures at 480 regardless, so this costs it nothing.
          width: { ideal: 1280 },
          height: { ideal: 720 }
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

  // torso box plus hip->ankle, so the trainee's view shows the same gait
  // keypoints the out-of-step rule reads (and the supervisor's watch view).
  const SWEEP_EDGES: [number, number][] = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 12], [3, 13]];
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
    // the <video> uses object-cover, so the frame is scaled to cover the box and
    // centre-cropped; normalized coords must go through the same scale/offset
    const scale = video.videoWidth && video.videoHeight
      ? Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight)
      : 1;
    const W = video.videoWidth ? video.videoWidth * scale : canvas.width;
    const H = video.videoHeight ? video.videoHeight * scale : canvas.height;
    const offX = (canvas.width - W) / 2, offY = (canvas.height - H) / 2;
    const X = (n: number) => offX + n * W;
    const Y = (n: number) => offY + n * H;

    if (d.task === 'sweep' && d.kpts) {
      const kp = d.kpts as number[][];
      const ok = (i: number) => kp[i][2] >= 0.3;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff00ff';
      for (const [a, b] of SWEEP_EDGES) {
        if (ok(a) && ok(b)) {
          ctx.beginPath(); ctx.moveTo(X(kp[a][0]), Y(kp[a][1])); ctx.lineTo(X(kp[b][0]), Y(kp[b][1])); ctx.stroke();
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
        ctx.beginPath(); ctx.moveTo(X(piv[0]), Y(piv[1])); ctx.lineTo(X(tip[0]), Y(tip[1])); ctx.stroke();
      }
      // 12-kpt schema: 0-3 torso, 4-5 wrists, 6 grip, 7 tip, 8-9 elbows, 10-11 shoulder edges
      const cols = ['#00c8ff', '#00c8ff', '#00c8ff', '#00c8ff', '#ffa500', '#ffa500', '#ffff00', '#ff3030',
                    '#ff00ff', '#ff00ff', '#00ff00', '#00ff00'];
      if (kp.length > 11 && kp[10][2] >= 0.3 && kp[11][2] >= 0.3) {
        ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X(kp[10][0]), Y(kp[10][1])); ctx.lineTo(X(kp[11][0]), Y(kp[11][1])); ctx.stroke();
      }
      kp.forEach((p, i) => {
        if (p[2] >= 0.3) { ctx.fillStyle = cols[i] ?? '#ffffff'; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 5, 0, 7); ctx.fill(); }
      });
    } else if (d.task === 'hand' && d.lm) {
      const lm = d.lm as number[][];
      ctx.strokeStyle = '#00dc78'; ctx.lineWidth = 2;
      for (const [a, b] of HAND_EDGES) {
        ctx.beginPath(); ctx.moveTo(X(lm[a][0]), Y(lm[a][1])); ctx.lineTo(X(lm[b][0]), Y(lm[b][1])); ctx.stroke();
      }
      ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X(lm[5][0]), Y(lm[5][1])); ctx.lineTo(X(lm[17][0]), Y(lm[17][1])); ctx.stroke();
      ctx.fillStyle = '#ff3030';
      lm.forEach((p) => { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 3, 0, 7); ctx.fill(); });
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

  const connectLiveStream = async (sid: string) => {
    let token = '';
    try {
      token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || '';
    } catch { /* no token -> server closes with 4401 */ }

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/api/sessions/${sid}/stream/ws?token=${encodeURIComponent(token)}`);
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
        else {
          setLiveSignal(d.roll != null ? `knuckle roll ${d.roll > 0 ? '+' : ''}${d.roll}°` : 'no hand detected');
          setLiveRoll(d.roll ?? null);
        }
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
      setStreamStatus('disconnected');   // NOT 'not started' — that disables Stop and strands the user
      setMessage('Live analysis disconnected. Press Stop Session to end the session.');
      stopCamera();          // camera must not stay on when not streaming
    };

    // capture loop: one JPEG at a time, waiting for each result (backpressure)
    const capture = document.createElement('canvas');
    frameTimerRef.current = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2 || inflightRef.current || ws.readyState !== WebSocket.OPEN) return;
      // The hand view needs the pixels: the cane hand is small in a far-view
      // shot, and detection measured 0% at 480 wide, 29% at 960 and 34% at
      // 1280 on the same clip. The sweep view reads a whole body and stays at
      // 480, where it is already accurate and twice as fast.
      const w = taskType === 'hand' ? 1280 : 480;
      const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
      capture.width = w; capture.height = h;
      capture.getContext('2d')?.drawImage(v, 0, 0, w, h);
      capture.toBlob((blob) => {
        if (blob && ws.readyState === WebSocket.OPEN) {
          inflightRef.current = true;
          blob.arrayBuffer().then((buf) => ws.send(buf));
        }
      }, 'image/jpeg', 0.7);
    }, 40);   // fast tick; the inflight guard back-pressures each task to its
               // real round-trip: hand (~30ms) runs ~25fps, sweep self-paces at ~8fps
  };

  const handleStartStream = async () => {
    setLoading(true);
    try {
      // camera FIRST: if permission is denied nothing else may happen —
      // creating the session before the camera left an orphan "live" session
      // in the supervisor's counts whenever permission was refused
      if (!streamRef.current) {
        const s = await initCamera();
        if (!s) {
          throw new Error('Camera not available');
        }
      }

      let sid = sessionIdRef.current;
      if (!sid) {
        // Practice mode: the session comes into existence the moment practice starts
        const created = await createSession({ task_type: taskType });
        sid = String(created.id);
        sessionIdRef.current = sid;
        setSession(created);
      }

      await connectLiveStream(sid);

      // record the processed view (camera frame + keypoint overlay composited
      // onto one canvas) so the archived video shows the CV result
      if (streamRef.current && videoRef.current) {
        chunksRef.current = [];
        const v = videoRef.current;
        const comp = document.createElement('canvas');
        comp.width = v.videoWidth || 640;
        comp.height = v.videoHeight || 480;
        const cctx = comp.getContext('2d');
        const draw = () => {
          if (v.videoWidth && comp.width !== v.videoWidth) {
            comp.width = v.videoWidth;
            comp.height = v.videoHeight;
          }
          if (cctx) {
            cctx.drawImage(v, 0, 0, comp.width, comp.height);
            const ov = overlayRef.current;
            if (ov && ov.width > 0) cctx.drawImage(ov, 0, 0, comp.width, comp.height);
          }
          // Browsers pause requestAnimationFrame in a hidden tab, which would
          // freeze the recording on its last frame; timers keep firing (clamped
          // to ~1 fps), so the archive keeps advancing while the user is away.
          if (document.hidden) {
            drawTimerRef.current = window.setTimeout(draw, 66);
          } else {
            drawRafRef.current = requestAnimationFrame(draw);
          }
        };
        drawFnRef.current = draw;
        draw();
        const compStream = comp.captureStream(15);
        streamRef.current.getAudioTracks().forEach((t) => compStream.addTrack(t));
        const rec = new MediaRecorder(compStream);
        rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
        rec.start(1000);
        recorderRef.current = rec;
      }

      const result = await startStream(sid);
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
    const sid = sessionIdRef.current;
    if (!sid) return;

    setLoading(true);
    try {
      const recording = await stopRecording();   // flush before tracks stop

      stopLiveStream();

      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }

      stopCamera();

      if (recording) {
        try {
          await uploadSessionRecording(
            new File([recording], `session-${sid}.webm`, { type: 'video/webm' }), Number(sid));
          addNotification({ type: 'success', message: 'Practice recording saved' });
        } catch {
          addNotification({ type: 'warning', message: 'Recording could not be saved' });
        }
      }

      const result = await stopStream(sid);
      setSession(result);
      setStreamStatus('ended');
      setIsStreaming(false);
      setIsAudioConnected(false);
      
      speak('Session ended');
      addNotification({ type: 'success', message: 'Session ended successfully' });
      navigate(`/trainee/video-review/${sid}`, { state: { from: '/trainee/practice' } });   // straight to the archived replay
    } catch (err: any) {
      setMessage(err.message || 'Failed to stop session');
      speak(err.message || 'Failed to stop session');
      addNotification({ type: 'error', message: err.message || 'Failed to stop session' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-6"
      // the focus announcer reads this to leave coaching cues alone while a
      // session is running
      data-live-session={isStreaming ? 'active' : undefined}
    >
      <div className="flex-1 min-w-0">
        <Card padding="lg">
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Live Cane Practice</p>
                <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mt-1">
                  {session ? getTaskLabel(session.task_type) : getTaskLabel(taskType)}
                </h2>
                {!routeSessionId && !session && (
                  <div className="flex gap-2 mt-3">
                    {(['sweep', 'hand'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTaskType(t)}
                        data-announce={`${getTaskLabel(t)} task option ${taskType === t ? 'selected' : ''}`}
                        className={`px-3 py-1.5 rounded-[var(--radius-button)] text-xs font-medium transition-all ${
                          taskType === t
                            ? 'bg-[var(--color-accent)] text-white'
                            : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {getTaskLabel(t)}
                      </button>
                    ))}
                  </div>
                )}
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
            {(session?.task_type ?? taskType) === 'hand' ? (
              <div className="flex flex-col items-center gap-2 py-4">
                <h2 id="feedback-title" className="text-lg font-semibold text-[var(--color-text-primary)]">Wrist Roll</h2>
                <span
                  className={`text-5xl font-bold tabular-nums ${
                    liveRoll == null
                      ? 'text-[var(--color-text-muted)]'
                      : Math.abs(liveRoll) > ROLL_LIMIT
                        ? 'text-[var(--color-danger)]'
                        : 'text-[var(--color-success)]'
                  }`}
                  aria-live="off"
                >
                  {liveRoll == null ? '—' : `${liveRoll > 0 ? '+' : ''}${Math.round(liveRoll)}°`}
                </span>
                <p aria-live="polite" className={`text-sm font-medium ${
                  liveRoll == null
                    ? 'text-[var(--color-text-muted)]'
                    : Math.abs(liveRoll) > ROLL_LIMIT
                      ? 'text-[var(--color-danger)]'
                      : 'text-[var(--color-success)]'
                }`}>
                  {liveRoll == null ? 'No hand detected' : Math.abs(liveRoll) > ROLL_LIMIT ? 'Rolling — keep the wrist flat' : 'Neutral grip'}
                </p>
              </div>
            ) : (
              <h2 id="feedback-title" className="text-lg font-semibold text-[var(--color-text-primary)]">Live Cues</h2>
            )}

            {liveEvents.length === 0 && (session?.task_type ?? taskType) !== 'hand' && (
              <p className="text-sm text-[var(--color-text-muted)]">Cues will appear here as they fire.</p>
            )}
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

          </div>
        </Card>
      </div>
    </div>
  );
}