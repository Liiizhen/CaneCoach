import { useRef, useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Radio, Square, Volume2, Mic, MicOff, Camera as CameraIcon, CameraOff } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { getSession, startStream, stopStream, startWebRTCSession, sendIceCandidate } from '../../lib/placeholderService';
import { getTaskLabel, getStatusLabel, getStatusTone } from '../../utils/session';

export function LiveSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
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
    initCamera();

    return () => {
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [sessionId]);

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

  const createWebRTCConnection = async () => {
    if (!sessionId) {
      setMessage('Session ID is missing');
      speak('Session ID is missing');
      return;
    }

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
      ],
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require'
    });

    peerConnectionRef.current = pc;

    if (stream) {
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && sessionId) {
        sendIceCandidate(sessionId, event.candidate).catch((error) => {
          console.error('Failed to send ICE candidate:', error);
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        speak('Stream connected');
        addNotification({ type: 'success', message: 'Stream connected successfully' });
      } else if (pc.connectionState === 'failed') {
        speak('Stream connection failed');
        addNotification({ type: 'error', message: 'Stream connection failed' });
        setIsStreaming(false);
        setIsAudioConnected(false);
        setStreamStatus('not started');
      } else if (pc.connectionState === 'disconnected') {
        speak('Stream disconnected');
        addNotification({ type: 'warning', message: 'Stream disconnected' });
        setIsAudioConnected(false);
      }
    };

    pc.ontrack = (event) => {
      console.log('Remote track received:', event.track);
      if (event.track.kind === 'audio' && audioRef.current) {
        audioRef.current.srcObject = event.streams[0];
        audioRef.current.play().catch((err) => {
          console.warn('Audio play failed:', err);
        });
        setIsAudioConnected(true);
        speak('Audio connection established');
        addNotification({ type: 'success', message: 'Audio connection established' });
      }
    };

    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: false
    });
    await pc.setLocalDescription(offer);

    const response = await startWebRTCSession(sessionId, pc.localDescription);
    
    if (response.sdp) {
      const answer = new RTCSessionDescription(response.sdp);
      await pc.setRemoteDescription(answer);
    }

    return pc;
  };

  const handleStartStream = async () => {
    if (!sessionId) {
      setMessage('Session ID is missing');
      speak('Session ID is missing');
      return;
    }

    setLoading(true);
    try {
      if (!stream) {
        await initCamera();
        if (!stream) {
          throw new Error('Camera not available');
        }
      }

      await createWebRTCConnection();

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
      
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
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
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }

      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }

      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        setStream(null);
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      }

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
                
                {!isStreaming && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
                    <CameraIcon size={48} className="text-white/60 mb-3" />
                    <p className="text-white text-sm px-4 text-center">
                      Camera ready. Click "Start Stream" to begin.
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
                The current backend has not implemented feedback-events yet. These cards preserve the proposed page design and audio behaviour.
              </p>
            </div>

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