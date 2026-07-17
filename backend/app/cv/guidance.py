"""Streaming signal-processing + feedback for cane technique (FAR sweep + NEAR roll).

Two analyzers, per-frame streaming, no I/O:
  FarGuidance  <- (t, tip_lat, body_angle)   from the far student (8-kpt)
  NearGuidance <- (t, roll2d, palm3d)        from MediaPipe Hands

Design: smooth (EMA) -> reversal detection with a deadband -> per-half-cycle
metrics (peak / amplitude / duration) -> threshold against O&M-informed bands ->
cue, debounced by a per-kind cooldown. Each cue carries a confidence.

ALL thresholds live in CONFIG and are ILLUSTRATIVE placeholders — they need
real O&M (Orientation & Mobility) calibration against graded user data.
Defaults come from Nelson's analyze_angle.py working bands + shoulder-width geometry.
"""
import numpy as np

CONFIG = {
    # ---- FAR: sweep width = body-frame cane-angle swing per half-sweep (deg).
    # Perspective-robust (angle on the rigid cane), unlike shoulder-pixel width.
    # Bands calibrated to Nelson's deliberate sweep.mp4 (good-technique proxy):
    # swing p10-p90 = 54-70deg, dur 0.87-1.30s. Pending real O&M calibration.
    "ANG_LO": 45.0,        # swing below => arc too narrow, feet exposed -> "wider"
    "ANG_HI": 80.0,        # swing above => arc too wide -> "narrower"
    "ANG_DB": 8.0,         # reversal deadband (deg) to ignore jitter
    "T_FAST": 0.6,         # half-sweep faster than this => coverage gaps -> "slow down"
    "T_SLOW": 1.6,         # half-sweep slower than this => too slow -> "a bit faster"
    "DRIFT_DEG": 20.0,     # |mean turning-point angle| above => arc off body-centre -> "centre it"
    # ---- NEAR: roll per-cycle amplitude (deg) ----
    "R_LO": 20.0, "R_HI": 120.0, "ROLL_DB": 12.0,
    "ROLL_JUMP": 90.0,     # per-frame roll jump above this => palm-normal sign flip, drop it
    "GAP_RESET": 0.3,      # detection gap (s) above this => reset rhythm (don't span dropouts)
    "RHYTHM_CV": 0.35,     # period coeff-of-variation above this => "keep a steady rhythm"
    # ---- debounce ----
    "COOLDOWN": 2.0,
}


class EMA:
    def __init__(self, a): self.a = a; self.v = None
    def __call__(self, x):
        if x is None or (isinstance(x, float) and np.isnan(x)): return self.v
        self.v = x if self.v is None else self.a * x + (1 - self.a) * self.v
        return self.v


class Unwrap:
    """Undo +/-180 wrap so a rotating angle becomes continuous."""
    def __init__(self): self.prev = None; self.acc = 0.0
    def __call__(self, x):
        if x is None or np.isnan(x): return None
        if self.prev is None: self.acc = x
        else: self.acc += (x - self.prev + 180) % 360 - 180
        self.prev = x
        return self.acc


class Reversal:
    """Track extrema of a 1-D signal; on each reversal (> deadband) emit the half-cycle
    that just ended: {peak, prev_peak, amp, dur, side}. peak = signal value at the
    turning point, side = sign(peak)."""
    def __init__(self, db):
        self.db = db; self.dir = 0
        self.ext = None; self.ext_t = None; self.prev = None; self.prev_t = None
    def _emit(self):
        out = None
        if self.prev is not None:
            out = {"peak": self.ext, "prev_peak": self.prev,
                   "amp": abs(self.ext - self.prev), "dur": self.ext_t - self.prev_t,
                   "side": int(np.sign(self.ext))}
        self.prev, self.prev_t = self.ext, self.ext_t
        return out
    def update(self, t, x):
        if x is None: return None
        if self.ext is None: self.ext = x; self.ext_t = t; return None
        if self.dir == 0:
            if x > self.ext + self.db: self.dir = 1
            elif x < self.ext - self.db: self.dir = -1
            if (self.dir >= 0 and x > self.ext) or (self.dir <= 0 and x < self.ext):
                self.ext = x; self.ext_t = t
            return None
        if self.dir > 0:
            if x > self.ext: self.ext = x; self.ext_t = t
            elif x < self.ext - self.db:
                o = self._emit(); self.dir = -1; self.ext = x; self.ext_t = t; return o
        else:
            if x < self.ext: self.ext = x; self.ext_t = t
            elif x > self.ext + self.db:
                o = self._emit(); self.dir = 1; self.ext = x; self.ext_t = t; return o
        return None


class _Debounce:
    def __init__(self, cooldown): self.cooldown = cooldown; self.last = {}
    def fire(self, t, kind, cue, value, conf):
        if t - self.last.get(kind, -1e9) < self.cooldown: return None
        self.last[kind] = t
        return {"t": round(t, 2), "kind": kind, "cue": cue,
                "value": round(float(value), 2), "confidence": round(float(conf), 2)}


class FarGuidance:
    """Sweep technique from the far student, driven by the body-frame cane angle
    (perspective-robust): width (swing amplitude), speed (half-sweep duration),
    drift (arc not centred on the body midline)."""
    def __init__(self, cfg=CONFIG):
        self.c = cfg
        self.ang = EMA(0.5)
        self.sweep = Reversal(cfg["ANG_DB"])
        self.db = _Debounce(cfg["COOLDOWN"])
        self.peaks = []        # recent signed turning-point angles -> centre/drift

    def update(self, t, body_angle=None, conf=1.0):
        c = self.c; out = []
        if body_angle is None or np.isnan(body_angle):
            return out
        hc = self.sweep.update(t, self.ang(body_angle))
        if hc:
            amp = hc["amp"]; dur = hc["dur"]
            if amp < c["ANG_LO"]:
                out.append(self.db.fire(t, "width", "sweep a little wider", amp, conf))
            elif amp > c["ANG_HI"]:
                out.append(self.db.fire(t, "width", "narrower arc", amp, conf))
            if dur < c["T_FAST"]:
                out.append(self.db.fire(t, "speed", "slow down", dur, conf))
            elif dur > c["T_SLOW"]:
                out.append(self.db.fire(t, "speed", "a bit faster", dur, conf))
            # drift: turning-point angles should straddle 0 (arc centred on torso)
            self.peaks.append(hc["peak"]); self.peaks = self.peaks[-6:]
            if len(self.peaks) >= 4:
                m = float(np.mean(self.peaks))
                if abs(m) > c["DRIFT_DEG"]:
                    side = "right" if m > 0 else "left"
                    out.append(self.db.fire(t, "drift", f"arc off-centre ({side})", m, conf))
        return [e for e in out if e]


class NearGuidance:
    """Grip-roll technique from MediaPipe hand: roll amplitude + rhythm.
    Prefers the 3-D palm tilt (world landmarks); falls back to the 2-D knuckle line."""
    def __init__(self, cfg=CONFIG):
        self.c = cfg
        self.uw = Unwrap(); self.roll = EMA(0.4)
        self.cyc = Reversal(cfg["ROLL_DB"])
        self.db = _Debounce(cfg["COOLDOWN"])
        self.periods = []
        self.prev_raw = None; self.prev_t = None

    def update(self, t, roll2d=None, palm3d=None, conf=1.0):
        c = self.c; out = []
        raw = palm3d if (palm3d is not None and not np.isnan(palm3d)) else roll2d
        if raw is None or np.isnan(raw): return out
        # detection gap -> reset rhythm (periods must not span dropouts)
        if self.prev_t is not None and t - self.prev_t > c["GAP_RESET"]:
            self.periods = []; self.prev_raw = None
        # per-frame jump gate: palm-normal sign flip produces a spurious ~180 jump
        if self.prev_raw is not None and abs(raw - self.prev_raw) > c["ROLL_JUMP"]:
            self.prev_t = t; return out
        self.prev_raw = raw; self.prev_t = t
        hc = self.cyc.update(t, self.roll(self.uw(raw)))
        if hc:
            amp = hc["amp"]; dur = hc["dur"]
            if amp < c["R_LO"]:
                out.append(self.db.fire(t, "roll", "roll the grip more", amp, conf))
            elif amp > c["R_HI"]:
                out.append(self.db.fire(t, "roll", "too much roll", amp, conf))
            # rhythm: coefficient of variation of recent half-cycle periods
            self.periods.append(dur); self.periods = self.periods[-6:]
            if len(self.periods) >= 4:
                p = np.array(self.periods); cv = float(p.std() / (p.mean() + 1e-6))
                if cv > c["RHYTHM_CV"]:
                    out.append(self.db.fire(t, "rhythm", "keep a steady rhythm", cv, conf))
        return [e for e in out if e]
