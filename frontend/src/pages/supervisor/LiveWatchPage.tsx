import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Radio } from 'lucide-react';

// US2.5 supervisor live-monitor: read-only mirror of a trainee's live session.
// The backend forwards the trainee's frames + CV output over /stream/watch;
// we render the frame and draw the same overlay the trainee sees.

const SWEEP_EDGES: [number, number][] = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 12], [3, 13]];
const HAND_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10],
  [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18],
  [18, 19], [19, 20], [0, 17]];

interface Cue { t: number; kind: string; cue: string }

export function LiveWatchPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [state, setState] = useState<'connecting' | 'live' | 'ended' | 'error'>('connecting');
  const [signal, setSignal] = useState('');
  const [cues, setCues] = useState<Cue[]>([]);

  const drawOverlay = (d: any) => {
    const canvas = overlayRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    canvas.width = img.clientWidth;
    canvas.height = img.clientHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const W = canvas.width, H = canvas.height;
    if (d.task === 'sweep' && d.kpts) {
      const kp = d.kpts as number[][];
      const ok = (i: number) => kp[i] && kp[i][2] >= 0.3;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff00ff';
      for (const [a, b] of SWEEP_EDGES) {
        if (ok(a) && ok(b)) {
          ctx.beginPath(); ctx.moveTo(kp[a][0] * W, kp[a][1] * H); ctx.lineTo(kp[b][0] * W, kp[b][1] * H); ctx.stroke();
        }
      }
      if (ok(6) && ok(7)) {
        const grip = kp[6], tip = kp[7];
        const wr = [4, 5].filter(ok).map((i) => kp[i]);
        const piv = wr.length
          ? wr.reduce((a, b) => (Math.hypot(a[0] - grip[0], a[1] - grip[1]) < Math.hypot(b[0] - grip[0], b[1] - grip[1]) ? a : b))
          : grip;
        ctx.strokeStyle = '#00ff00';
        ctx.beginPath(); ctx.moveTo(piv[0] * W, piv[1] * H); ctx.lineTo(tip[0] * W, tip[1] * H); ctx.stroke();
      }
      // 14-kpt schema: 0-3 torso, 4-5 wrists, 6 grip, 7 tip, 8-9 elbows,
      // 10-11 shoulder edges, 12-13 ankles
      const cols = ['#00c8ff', '#00c8ff', '#00c8ff', '#00c8ff', '#ffa500', '#ffa500', '#ffff00', '#ff3030',
                    '#ff00ff', '#ff00ff', '#00ff00', '#00ff00', '#ff8800', '#ff8800'];
      kp.forEach((p, i) => {
        if (p[2] >= 0.3) { ctx.fillStyle = cols[i] ?? '#ffffff'; ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, 5, 0, 7); ctx.fill(); }
      });
    } else if (d.task === 'hand' && d.lm) {
      const lm = d.lm as number[][];
      ctx.strokeStyle = '#00dc78'; ctx.lineWidth = 2;
      for (const [a, b] of HAND_EDGES) {
        ctx.beginPath(); ctx.moveTo(lm[a][0] * W, lm[a][1] * H); ctx.lineTo(lm[b][0] * W, lm[b][1] * H); ctx.stroke();
      }
      ctx.fillStyle = '#ff3030';
      lm.forEach((p) => { ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, 3, 0, 7); ctx.fill(); });
    }
  };

  useEffect(() => {
    let token = '';
    try {
      token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token || '';
    } catch { /* server closes with 4401 */ }
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/api/sessions/${sessionId}/stream/watch?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;
    ws.onopen = () => setState('live');
    ws.onerror = () => setState('error');
    ws.onclose = () => setState((s) => (s === 'live' ? 'ended' : s));
    ws.onmessage = (ev) => {
      try {
        const d = JSON.parse(ev.data);
        if (d.end) { setState('ended'); return; }
        if (d.frame && imgRef.current) {
          imgRef.current.src = `data:image/jpeg;base64,${d.frame}`;
        }
        drawOverlay(d);
        if (d.task === 'sweep') setSignal(d.angle != null ? `cane angle ${d.angle > 0 ? '+' : ''}${d.angle}°` : 'no detection');
        else setSignal(d.roll != null ? `knuckle roll ${d.roll > 0 ? '+' : ''}${d.roll}°` : 'no hand detected');
        for (const e of d.events || []) {
          setCues((prev) => [{ t: d.t, kind: e.kind, cue: e.cue }, ...prev].slice(0, 20));
        }
      } catch { /* malformed packet — skip */ }
    };
    const ping = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 15000);
    return () => {
      window.clearInterval(ping);
      ws.onclose = null;
      ws.close();
      wsRef.current = null;
    };
  }, [sessionId]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]" data-announce="Back button">
          <ArrowLeft size={18} /> Back
        </button>
        <span className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${
          state === 'live'
            ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
            : 'bg-[var(--color-warning)]/10 text-[var(--color-warning)]'
        }`}>
          <Radio size={16} />
          {state === 'live' ? 'LIVE — watching session' : state === 'connecting' ? 'Connecting…' : state === 'ended' ? 'Session ended' : 'Connection failed'}
        </span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 relative bg-black rounded-xl overflow-hidden min-h-[300px]">
          <img ref={imgRef} alt="Trainee live stream" className="w-full block" />
          <canvas ref={overlayRef} className="absolute inset-0 pointer-events-none" />
          {signal && (
            <div className="absolute bottom-2 left-2 px-2 py-1 rounded bg-black/60 text-white text-xs">{signal}</div>
          )}
        </div>
        <div className="bg-[var(--color-surface)] rounded-xl p-4">
          <h2 className="font-semibold mb-3">Live cues</h2>
          {cues.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">No cues yet — they appear here the moment the AI speaks to the trainee.</p>
          ) : (
            <ul className="space-y-2">
              {cues.map((c, i) => (
                <li key={i} className="text-sm flex items-baseline gap-2">
                  <span className="text-xs text-[var(--color-text-secondary)] tabular-nums">{c.t.toFixed(1)}s</span>
                  <span className="px-1.5 py-0.5 rounded text-xs bg-[var(--color-primary)]/10 text-[var(--color-primary)]">{c.kind}</span>
                  <span>{c.cue}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
