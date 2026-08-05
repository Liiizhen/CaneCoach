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
    # Bands calibrated to the O&M client's labelled clips (2026-07):
    # good swing p50 32-52deg | "too narrow" clips 19-23 | "too wide" clips 68-83.
    "ANG_LO": 27.0,        # swing below => arc too narrow, feet exposed -> "wider"
    "ANG_HI": 60.0,        # swing above => arc too wide -> "narrower"
    "ANG_DB": 8.0,         # reversal deadband (deg) to ignore jitter
    # Speed is judged against the WALK, not the clock, whenever strides are
    # available: the client's written ideal is one tap per step, and on his own
    # good-technique clips the sweep/stride period ratio sits at 1.02-1.07.
    # A sweep half-cycle outside [SYNC_LO, SYNC_HI] x the recent median stride
    # cues; the absolute bands below remain only as the standing-still fallback
    # (stationary practice has no stride to compare against).
    # Stride-synchronised speed judgement is POSTPONED (decision 2026-08-06):
    # every clip the client supplied sits at a tempo ratio of ~1, so there is
    # no exemplar to calibrate a band against, and the local ratio estimate has
    # heavy-tailed noise from occasionally missed turning points. While strides
    # are detected the speed rule therefore stays silent; the absolute clock
    # bands below apply to stationary practice only.
    # Speed/tempo feedback is disabled ENTIRELY for now (decision 2026-08-06):
    # the stride-synchronised judgement needs a redesign and a calibrated
    # exemplar, and the absolute clock bands kept firing on brisk stationary
    # practice. Better no tempo advice than miscalibrated tempo advice.
    "SPEED_FEEDBACK": False,
    "SYNC_SPEED": False,   # enable after redesign (window-robust estimator)
    "SYNC_LO": 0.40,
    "SYNC_HI": 2.50,
    "SYNC_WIN": 5.0,       # strides older than this no longer represent the walk
    "T_FAST": 0.6,         # standing fallback: half-sweep faster => "slow down"
    "T_SLOW": 1.6,         # standing fallback: half-sweep slower => "a bit faster"
    "T_MIN": 0.25,         # half-sweeps shorter than this are detector jitter, not motion
    "DRIFT_DEG": 12.0,     # |mean turning-point angle| above => arc off-centre (calibrated:
                           # good +-8 max, asymmetric-fault clips +-17..21)
    # hand-midline: grip lateral offset from hip midline, normalized by shoulder-EDGE
    # width. Calibrated on client labels: good ~0.01, hand-off-midline clip ~0.40
    # (asymmetric-arc clip sits at ~0.29 -> margin is thin, one clip per class).
    "HAND_OFF": 0.45,
    # Hand-midline is a POSTURE, so it is judged on a rolling median: a single
    # wide reach carries the grip off-centre for ~1 s (second filming setup,
    # labelled good) while the real fault holds it there — rolling 4 s medians:
    # true fault clips 0.46, every good/other clip <=0.41.
    "HAND_MED_WIN": 4.0,
    "HAND_MED": 0.43,
    # ---- NEAR: roll per-cycle amplitude (deg). Per the O&M client, wrist ROLLING
    # is a FAULT (correct technique = lateral wrist movement): cue "Do not roll
    # wrist" when roll amplitude exceeds R_BAD. (Earlier "roll more" cue was a
    # wrong assumption and is removed.) R_BAD pending close-up calibration.
    "R_BAD": 45.0, "ROLL_DB": 12.0,
    "ROLL_JUMP": 90.0,     # per-frame roll jump above this => palm-normal sign flip, drop it
    "GAP_RESET": 0.3,      # detection gap (s) above this => reset rhythm (don't span dropouts)
    "RHYTHM_CV": 0.35,     # period coeff-of-variation above this => "keep a steady rhythm"
    # ---- FAR: out-of-step (cane-gait coordination, needs the 14-kpt student).
    # Client definition: the cane tip should be on the side of the REAR foot,
    # i.e. opposite the stepping foot. step signal = ankle-y difference / torso.
    "STEP_DB": 0.20,        # reversal deadband on the step signal (hip-width units)
    # A real stride swings the ankles far and slowly; keypoint jitter produces
    # small, fast reversals that clear the deadband but are not steps. In
    # hip-width units, strides measure 0.6-2.2 across BOTH filming setups
    # while standing clips produce no deadband-clearing reversal at all.
    "STEP_AMP": 0.40,       # half-cycle swing below this is not a stride
    "STEP_TMIN": 0.2,       # half-cycle shorter than this is not a stride
    # Segmentation sometimes splits one physical step into two events a tenth
    # of a second apart; the fragment carries a half-formed side reading that
    # breaks the consecutive-mismatch run. Events closer than this to the
    # previous accepted stride are the same step.
    "STEP_MERGE": 0.35,
    # Mid-swing the tip crosses the body, so its side means nothing there; only
    # judge an event once the tip is clearly to one side.
    "STEP_SIG": 0.10,       # |tip lateral| below this => tip mid-swing, skip the event
    # All four of the last four strides must be on the cane's side. The client's
    # definition is strict alternation, so a genuine fault is sustained; 3-of-4
    # let a single mis-detected stride convict a correctly-alternating walk.
    "STEP_BAD": 4,          # same-side step events (of the last 4) => cue
    # A measured value sitting on a band edge is a coin flip, not a fault: on the
    # client's good-technique clips the only cues left were a sweep of 26.7 deg
    # against a 27 deg band and a half-sweep of 0.58 s against 0.60 s. Coaching
    # on those is worse than silence, so a cue needs to clear its band by this
    # fraction. The labelled faults are far past it (narrow arcs 19-23 deg,
    # wide 68-83), so nothing real is lost.
    "BAND_MARGIN": 0.05,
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
            # Bootstrap: anchor stays FIXED until x drifts > db away from it.
            # (Tracking x here would compare against the previous frame and
            # deadlock on smooth signals — nothing moves 8 deg in one frame.)
            if x > self.ext + self.db:
                self.dir = 1; self.ext = x; self.ext_t = t
            elif x < self.ext - self.db:
                self.dir = -1; self.ext = x; self.ext_t = t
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
        self.goff = EMA(0.3)   # grip-midline offset, smoothed harder (posture, not motion)
        self.goff_hist = []    # (t, |ema|) for the rolling-median posture test
        self.width_run = 0     # consecutive half-cycles outside the same width band edge
        self.sweep = Reversal(cfg["ANG_DB"])
        self.db = _Debounce(cfg["COOLDOWN"])
        self.peaks = []        # recent signed turning-point angles -> centre/drift
        self.step = Reversal(cfg["STEP_DB"])
        self._gait = None      # latest (step, lat_l, lat_r, tip) sample
        self.step_hits = []    # recent step events: True = tip on stepping-foot side
        self.strides = []      # recent (t, duration) of qualifying strides -> walk tempo
        self.sweep_durs = []   # recent (t, duration) of sweep half-cycles -> sweep tempo

    def _update_gait(self, t, gait, conf, out):
        """Out-of-step: at each step event compare the stepping foot's lateral
        side with the cane tip's side — same side sustained => cue."""
        c = self.c
        if gait is None:
            return
        self._gait = gait
        ev = self.step.update(t, gait[0])
        if not ev:
            return
        if ev["amp"] < c["STEP_AMP"] or ev["dur"] < c["STEP_TMIN"]:
            return                      # keypoint jitter, not a stride
        if t - (self.strides[-1][0] if self.strides else -1e9) < c["STEP_MERGE"]:
            return                      # fragment of the stride just recorded
        self.strides.append((t, ev["dur"]))
        self.strides = [(ts, d) for (ts, d) in self.strides if t - ts <= c["SYNC_WIN"]]
        tip = self._gait[3]
        if abs(tip) < c["STEP_SIG"]:
            return                      # tip crossing the midline: no side to judge
        # peak > 0: L ankle lower in frame => the LEFT foot is the one forward.
        # The model labels the ankles, so the stepping foot's side is known
        # outright. Inferring it from that foot's lateral offset instead threw
        # away most strides — walking straight at the camera keeps both feet
        # near the midline — and the two agree on 98% of events anyway.
        # A person's left foot appears on the image right, so left => +1.
        foot_side = 1 if ev["side"] > 0 else -1
        self.step_hits.append((tip > 0) == (foot_side > 0))
        self.step_hits = self.step_hits[-4:]
        if len(self.step_hits) >= c["STEP_BAD"] and sum(self.step_hits) >= c["STEP_BAD"]:
            frac = sum(self.step_hits) / len(self.step_hits)
            e = self.db.fire(t, "step", "keep the cane opposite your stepping foot",
                             frac, conf)
            if e:
                out.append(e)
                self.step_hits = []

    def update(self, t, body_angle=None, grip_off=None, conf=1.0, gait=None):
        c = self.c; out = []
        self._update_gait(t, gait, conf, out)
        # hand-midline posture check (independent of sweep cycling)
        if grip_off is not None and not np.isnan(grip_off):
            g = self.goff(grip_off)
            if g is not None:
                self.goff_hist.append((t, abs(g)))
                self.goff_hist = [(ts, v) for (ts, v) in self.goff_hist
                                  if t - ts <= c["HAND_MED_WIN"]]
                if len(self.goff_hist) >= 15:
                    med = float(np.median([v for _, v in self.goff_hist]))
                    if med > c["HAND_MED"]:
                        out.append(self.db.fire(t, "hand", "move your hand to the midline", med, conf))
        if body_angle is None or np.isnan(body_angle):
            return [e for e in out if e]
        hc = self.sweep.update(t, self.ang(body_angle))
        if hc and hc["dur"] >= c["T_MIN"]:          # sub-T_MIN reversals = detector jitter
            amp = hc["amp"]; dur = hc["dur"]
            lo, hi = 1 - c["BAND_MARGIN"], 1 + c["BAND_MARGIN"]
            # a lone out-of-band half-cycle is a turn-around or a flourish, not
            # technique: it takes two consecutive on the same edge to cue
            if amp < c["ANG_LO"] * lo:
                self.width_run = self.width_run + 1 if self.width_run >= 0 else 1
                if self.width_run >= 2:
                    out.append(self.db.fire(t, "width", "sweep a little wider", amp, conf))
            elif amp > c["ANG_HI"] * hi:
                self.width_run = self.width_run - 1 if self.width_run <= 0 else -1
                if self.width_run <= -2:
                    out.append(self.db.fire(t, "width", "narrower arc", amp, conf))
            else:
                self.width_run = 0
            if not c.get("SPEED_FEEDBACK"):
                pass                        # tempo coaching postponed entirely
            self.sweep_durs.append((t, dur))
            self.sweep_durs = [(ts, d) for (ts, d) in self.sweep_durs if t - ts <= c["SYNC_WIN"]]
            strides = [d for (ts, d) in self.strides if t - ts <= c["SYNC_WIN"]]
            sweeps = [d for (ts, d) in self.sweep_durs]
            if not c.get("SPEED_FEEDBACK"):
                pass                        # no tempo cues of any kind
            elif strides:
                # walking: tempo-synchronised judgement is postponed (see
                # SYNC_SPEED above) — better silent than miscalibrated.
                if c.get("SYNC_SPEED") and len(strides) >= 3 and len(sweeps) >= 3:
                    ratio = float(np.median(sweeps)) / float(np.median(strides))
                    if ratio < c["SYNC_LO"]:
                        out.append(self.db.fire(t, "speed", "slow down", ratio, conf))
                    elif ratio > c["SYNC_HI"]:
                        out.append(self.db.fire(t, "speed", "a bit faster", ratio, conf))
            elif not strides:
                # genuinely stationary practice: the clock bands still apply.
                # (Any detected stride suppresses them instead — during walk
                # warm-up the tempo comparison simply isn't ready yet, and the
                # absolute bands were exactly the source of the old false
                # "slow down" on brisk-but-in-step walkers.)
                if dur < c["T_FAST"] * lo:
                    out.append(self.db.fire(t, "speed", "slow down", dur, conf))
                elif dur > c["T_SLOW"] * hi:
                    out.append(self.db.fire(t, "speed", "a bit faster", dur, conf))
            # drift: turning-point angles should straddle 0 (arc centred on torso)
            self.peaks.append(hc["peak"]); self.peaks = self.peaks[-6:]
            if len(self.peaks) >= 4:
                m = float(np.mean(self.peaks))
                if abs(m) > c["DRIFT_DEG"] * (1 + c["BAND_MARGIN"]):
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
        # sustained-oscillation roll verdict (works live, no post-pass):
        self.hist = []; self.hot_run = 0; self.last_eval = -1e9

    def update(self, t, roll2d=None, palm3d=None, conf=1.0):
        c = self.c; out = []
        raw = palm3d if (palm3d is not None and not np.isnan(palm3d)) else roll2d
        if raw is None or np.isnan(raw): return out
        # detection gap -> reset rhythm (periods must not span dropouts)
        if self.prev_t is not None and t - self.prev_t > c["GAP_RESET"]:
            self.periods = []; self.prev_raw = None   # std hist survives gaps: 3s windows tolerate sparse far-view tracking
        # sustained-std sampling happens BEFORE the jump gate: far-view tracking
        # is sparse and genuinely fast rolling makes big frame-to-frame deltas -
        # the gate only protects the cycle/rhythm detector below.
        self.hist.append((t, raw))
        if t - self.last_eval >= 1.0:
            self.last_eval = t
            w = [v for (tt, v) in self.hist if tt >= t - 3.0]
            self.hist = [(tt, v) for (tt, v) in self.hist if tt >= t - 6.0]
            if len(w) >= 8:
                sd = float(np.std(np.degrees(np.unwrap(np.radians(w)))))
                self.hot_run = self.hot_run + 1 if 60.0 < sd <= 150.0 else 0
                if self.hot_run >= 2:
                    out.append(self.db.fire(t, "roll", "do not roll your wrist", round(sd, 1), conf))
        # per-frame jump gate: palm-normal sign flip produces a spurious ~180 jump
        if self.prev_raw is not None and abs(raw - self.prev_raw) > c["ROLL_JUMP"]:
            self.prev_t = t; return [e for e in out if e]
        self.prev_raw = raw; self.prev_t = t
        u = self.uw(raw)
        # rolling = the knuckle line KEEPS oscillating hard. Amplitude of one
        # swing cannot separate rolling from normal lateral sweep in far view
        # (client-clip audit: good clips also swing >45 deg); sustained 3s-window
        # std does: >60 deg for 2+ consecutive windows, windows >150 deg are
        # tracker glitches.
        hc = self.cyc.update(t, self.roll(u))
        if hc:
            # Half-cycle periods are still tracked: the client's real rhythm rule
            # is cane-tap frequency == STEP frequency (a sweep/walking concern,
            # pending gait footage). Wrist-swing evenness during grip practice
            # is not in the client's checklist, so no cue fires here anymore.
            self.periods.append(hc["dur"]); self.periods = self.periods[-6:]
        return [e for e in out if e]
