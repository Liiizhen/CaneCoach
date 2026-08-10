"""Streaming signal-processing + feedback for cane technique (FAR sweep + NEAR roll).

Two analyzers, per-frame streaming, no I/O:
  FarGuidance  <- (t, tip_lat, body_angle)   from the far pose student
  NearGuidance <- (t, roll2d, palm3d)        from the 21-kpt hand landmarks

Design: smooth (EMA) -> reversal detection with a deadband -> per-half-cycle
metrics (peak / amplitude / duration) -> threshold against O&M-informed bands ->
cue, debounced by a per-kind cooldown. Each cue carries a confidence.

ALL thresholds live in CONFIG and are ILLUSTRATIVE placeholders — they need
real O&M (Orientation & Mobility) calibration against graded user data.
Defaults come from Nelson's analyze_angle.py working bands + shoulder-width geometry.

CONFIG below carries the defaults and the reasoning behind each number. Values
are then overridden from `params.json` next to this module (or the file named
by CANECOACH_PARAMS), so the thresholds can be retuned against new footage
without editing code. See docs/TUNING.md.
"""
import json
import os

import numpy as np

CONFIG = {
    # ---- FAR: sweep width = body-frame cane-angle swing per half-sweep (deg).
    # Perspective-robust (angle on the rigid cane), unlike shoulder-pixel width.
    # Bands calibrated to the O&M client's labelled clips (2026-07):
    # good swing p50 32-52deg | "too narrow" clips 19-23 | "too wide" clips 68-83.
    "ANG_LO": 27.0,        # swing below => arc too narrow, feet exposed -> "wider"
    "ANG_HI": 60.0,        # swing above => arc too wide -> "narrower"
    "ANG_DB": 8.0,         # reversal deadband (deg) to ignore jitter
    # ---- FAR: sweep tempo, judged against the WALK rather than the clock.
    # The client's written ideal is one sweep per stride, so the decision
    # variable is the period ratio cane/step. Both periods come from the
    # AUTOCORRELATION of their signals over SPEED_WIN seconds, not from
    # turning-point timing: measured over the 22 ankle-visible clips the
    # autocorrelation ratio sits at 1.00 (IQR 1.00-1.02) while the
    # turning-point ratio scatters over 0.69-1.48 on the same clips, because a
    # single missed or spurious reversal halves or doubles the estimate.
    #
    # SPEED_LO/HI are deliberately NOT +-5%: the autocorrelation period is
    # quantised to one frame of lag, which at a 1.5 s period and 30 fps is
    # +-2.2%, so a ratio of two such estimates carries about +-4.5% of pure
    # quantisation noise. A +-5% band therefore measures the estimator, not the
    # trainee: on the labelled clips it puts 18% of windows out of band
    # (40% on one correctly-paced clip). +-10% leaves 0% out of band on every
    # correctly-paced clip in both filming setups.
    #
    # HONEST LIMITATION: no clip in either setup shows a genuine tempo fault —
    # every trainee filmed so far sweeps once per stride. The band below is
    # therefore calibrated only against the NEGATIVE class. It is set where the
    # noise floor allows a cue, not where an O&M specialist says a fault
    # begins, and needs a labelled too-fast/too-slow exemplar before it can be
    # trusted to fire correctly.
    "SPEED_FEEDBACK": True,
    "SPEED_LO": 0.90,      # cane period below this x stride period => sweeping too fast
    "SPEED_HI": 1.10,      # above => sweeping too slow for the walk
    "SPEED_WIN": 6.0,      # autocorrelation window (s). An autocorrelation can only
                       # resolve periods up to about half its window, so 6 s is
                       # what it takes to see a trainee sweeping at HALF the
                       # walking rate (a 3 s sweep): at 4 s that fault is missed
                       # entirely. The cost is latency — the first tempo cue
                       # cannot arrive before ~6.4 s of continuous tracking.
    "SPEED_EVAL": 0.5,     # re-estimate at most this often (s)
    "SPEED_RUN": 3,        # consecutive out-of-band estimates before cueing
    # Gates. Without them the ratio is computed from a step signal that is not
    # a walk at all: a fragmented step signal or an implausible period produced
    # every one of the ratio outliers in the labelled set.
    "SPEED_T_MIN": 0.7,    # stride periods outside [MIN, MAX] are not walking
    "SPEED_T_MAX": 2.5,
    "SPEED_REG": 0.35,     # first ACF peak height required of BOTH signals; below
                           # => not periodic enough to time (fragmented ankles, or a
                           # sweep whose period the autocorrelation cannot resolve).
                           # Correctly-paced clips measure 0.41-0.69.
    "SPEED_COVER": 0.60,   # fraction of the window's frames that must have
                           # produced a gait reading before a tempo verdict
    "SPEED_PMIN": 0.35,    # period search range for the autocorrelation (s)
    "SPEED_PMAX": 4.0,
    # Legacy turning-point tempo path, superseded by the ratio rule above and
    # kept only so the old behaviour can be reproduced when comparing.
    "SYNC_SPEED": False,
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
    "RHYTHM_CV": 0.35,     # period coeff-of-variation; cue retired (see NearGuidance.update), periods still tracked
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
    # PHASE detector. Out of step is a phase relationship, so measure it as one:
    # correlate the cane TIP's lateral offset against the step signal over one
    # walking cycle. The client's definition is exactly this correlation stated
    # in words — the tip should be opposite the stepping foot — so in-step
    # walking puts the two in opposition (r negative) and the fault puts them in
    # phase (r positive). Measured per clip: the two labelled out-of-step clips
    # sit at +0.79, the highest of the other 20 at +0.21, the rest at -0.13 to
    # -0.96. (The tip, not the body-frame cane angle: the angle carries the same
    # information at r = -0.98 to the tip, but with the opposite sign
    # convention, and it needs the grip keypoint the tip does not.)
    #
    # This replaces counting same-side step events as the primary detector.
    # Head to head on the 23 labelled clips: the phase test cues both
    # out-of-step clips at 0.86 s and 0.78 s with no false positives, where the
    # event counter needs 2.4-4.1 s and, when loosened enough to react sooner,
    # fires on two clips whose side readings are a 50% coin flip. The event
    # counter looks at one stride at a time, so a single mis-read side either
    # convicts or exonerates; the correlation weighs every frame in the window.
    "STEP_PHASE": True,     # use the phase detector (False = event counting only)
    "STEP_R": 0.45,         # window correlation above this => out of step.
                            # Halfway between the labelled faults (+0.79) and
                            # the highest correctly-stepping clip (+0.21).
    "STEP_PH_RUN": 2,       # consecutive out-of-band windows before cueing
    "STEP_PH_EVAL": 0.25,   # re-estimate at most this often (s)
    "STEP_PH_MIN": 8,       # absolute minimum samples in a correlation window
    "STEP_PH_COVER": 0.60,  # and at least this fraction of the frames that
                            # should have arrived in it. Below that the window
                            # is mostly holes and the correlation describes the
                            # dropouts, not the walk (8 fps, 40% loss: one false
                            # cue; 25% loss: none).
    "STEP_PH_HOLD": 2.0,    # how long a phase verdict suppresses the fallback
                            # event counter (s)
    "STEP_PH_CYCLES": 1.0,  # window length in walking cycles. Below one full
                            # cycle the sign of the correlation is a coin flip:
                            # correctly-stepping clips produce windows as low as
                            # -0.92 at half a cycle, against -0.98 for a real
                            # fault, and the classes only separate cleanly once
                            # the window covers a whole cycle (worst in-step
                            # window rises to +0.12).
    # Consecutive same-side strides required by the FALLBACK counter, which only
    # runs where the phase test cannot speak. Four, not two: measured same-side
    # rates are 80% and 94% on the labelled out-of-step clips and 0-6% on correct
    # technique, but a handful of clips labelled for OTHER faults sit near 50% —
    # a coin flip, where two consecutive same-side strides happen by chance a
    # quarter of the time. Simulating a live stream at 8 fps with 40-55% frame
    # loss, every false out-of-step cue came from this counter at 2 or 3; at 4
    # they vanish and genuine faults still cue 13, 12 and 8 times at 0%, 25% and
    # 40% loss. The phase test, not this, is what makes the cue fast.
    "STEP_BAD": 4,          # consecutive same-side strides required by the FALLBACK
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


def _load_params(cfg):
    """Overlay params.json (or $CANECOACH_PARAMS) onto the built-in defaults.

    Unknown keys and the documentation keys (leading underscore) are ignored, so
    the file can carry notes without breaking the load. A missing or unreadable
    file leaves the defaults in place — the system must still start.
    """
    path = os.environ.get("CANECOACH_PARAMS") or os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "params.json")
    try:
        with open(path) as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        return cfg
    for k, v in data.items():
        if k.startswith("_"):
            continue
        if k in cfg and isinstance(v, (int, float, bool)):
            cfg[k] = type(cfg[k])(v) if not isinstance(cfg[k], bool) else bool(v)
    return cfg


CONFIG = _load_params(CONFIG)


def acf_period(times, values, pmin, pmax):
    """Dominant period of a sampled signal by autocorrelation.

    Returns (period_seconds, first_peak_height) or (None, None). The peak
    height doubles as a periodicity score: a walk that the ankle detector is
    tracking cleanly peaks around 0.4-0.6, a fragmented one near zero.

    Turning-point timing is the obvious alternative and is what the width rule
    uses, but it is the wrong tool for a period: one missed reversal merges two
    half-cycles and doubles the estimate. Autocorrelation weighs the whole
    window, so a single bad frame moves it hardly at all.
    """
    if len(times) < 16:
        return None, None
    t = np.asarray(times, dtype=float)
    x = np.asarray(values, dtype=float)
    ok = np.isfinite(x)
    if ok.sum() < 16:
        return None, None
    # resample onto a uniform grid: the frame clock jitters, and gaps would
    # otherwise be read as signal
    dt = float(np.median(np.diff(t)))
    if not np.isfinite(dt) or dt <= 0:
        return None, None
    grid = np.arange(t[0], t[-1], dt)
    if len(grid) < 16:
        return None, None
    xi = np.interp(grid, t[ok], x[ok])
    xi = xi - xi.mean()
    sd = xi.std()
    if sd < 1e-6:
        return None, None                     # a flat signal has no period
    ac = np.correlate(xi, xi, "full")[len(xi) - 1:]
    ac = ac / ac[0]
    lo, hi = int(pmin / dt), min(int(pmax / dt), len(ac) - 1)
    if hi - lo < 3:
        return None, None
    seg = ac[lo:hi]
    rise = np.where(np.diff(seg) > 0)[0]      # first local maximum after a rise
    if len(rise) == 0:
        return None, None
    start = rise[0]
    peak = start + int(np.argmax(seg[start:]))
    return (lo + peak) * dt, float(seg[peak])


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
        self.abuf = []         # (t, smoothed cane angle) for the tempo autocorrelation
        self.sbuf = []         # (t, step signal) likewise
        self.tbuf = []         # (t, cane tip lateral) for the out-of-step phase test
        self.speed_run = 0     # consecutive out-of-band tempo estimates (signed)
        self.speed_next = -1e9  # next time the tempo estimate may be recomputed
        self.phase_run = 0     # consecutive anti-phase windows (out-of-step detector)
        self.phase_next = -1e9
        self.phase_seen = -1e9  # last time the phase detector produced a verdict
        self.frames = []       # timestamps of every frame seen -> true arrival rate

    def _update_gait(self, t, gait, conf, out):
        """Out-of-step: at each step event compare the stepping foot's lateral
        side with the cane tip's side — same side sustained => cue."""
        c = self.c
        if gait is None:
            return
        self._gait = gait
        self.sbuf.append((t, gait[0]))
        self.tbuf.append((t, gait[3]))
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
        if c.get("STEP_PHASE") and t - self.phase_seen <= c["STEP_PH_HOLD"]:
            return          # the phase detector is judging; it owns the verdict
        # Fallback: the phase test needs a cane ANGLE as well as a gait, so when
        # the grip is not detected (tip alone is enough for the gait signal, not
        # for the angle) it cannot speak. Counting same-side strides still can.
        self.step_hits.append((tip > 0) == (foot_side > 0))
        # Keep exactly STEP_BAD entries so the threshold means N CONSECUTIVE
        # same-side strides. The buffer used to be pinned at four regardless,
        # which turned STEP_BAD=3 into "3 of the last 4" — a weaker test that
        # fires on a walk whose side readings are essentially a coin flip.
        self.step_hits = self.step_hits[-c["STEP_BAD"]:]
        if len(self.step_hits) >= c["STEP_BAD"] and sum(self.step_hits) >= c["STEP_BAD"]:
            frac = sum(self.step_hits) / len(self.step_hits)
            e = self.db.fire(t, "step", "keep the cane opposite your stepping foot",
                             frac, conf)
            if e:
                out.append(e)
                self.step_hits = []

    def _frame_rate(self, t, look=3.0):
        """Frames per second actually arriving — EVERY frame, not just the ones
        that produced a gait reading.

        Measuring this off the gait buffer would defeat its own purpose: when
        detection is dropping frames that buffer thins out too, so the window
        would always look fully covered. Live streaming self-paces (roughly
        8 fps for the sweep view) and stutters, so the rate cannot be assumed
        from a camera setting either.
        """
        ts = [x for x in self.frames if t - x <= look]
        if len(ts) < 4:
            return None
        span = ts[-1] - ts[0]
        return (len(ts) - 1) / span if span > 0.5 else None

    def _update_phase(self, t, conf, out):
        """Out of step measured as a phase relationship rather than counted events.

        Correlates the cane tip's lateral offset with the step signal over one
        walking cycle: in step they oppose, out of step they move together.
        Reuses the tempo rule's gates — an implausible or non-periodic gait
        means there is nothing to be in step WITH, so the detector says nothing
        rather than guessing.
        """
        c = self.c
        if not c.get("STEP_PHASE") or t < self.phase_next:
            return
        self.phase_next = t + c["STEP_PH_EVAL"]
        # The period is only used to size the correlation window, so it does
        # not need the precision the tempo ratio does. Waiting for the 6 s
        # autocorrelation buffer to fill would delay the first cue to ~5.7 s;
        # two detected strides give a usable window length within ~2 s, and a
        # window 20% off still spans about one cycle. Once the buffer is full
        # the autocorrelation takes over, and with it the periodicity gate.
        win = c["SPEED_WIN"]
        sb = [(ts, v) for (ts, v) in self.sbuf if t - ts <= win]
        step_T = None
        if sb and sb[0][0] <= t - win * 0.9:
            step_T, reg = acf_period([ts for ts, _ in sb], [v for _, v in sb],
                                     c["SPEED_PMIN"], c["SPEED_PMAX"])
            if step_T is not None and (reg is None or reg < c["SPEED_REG"]):
                self.phase_run = 0      # gait not periodic: nothing to be in step with
                return
        if step_T is None:
            durs = [d for (ts, d) in self.strides if t - ts <= c["SYNC_WIN"]]
            if len(durs) < 2:
                return
            step_T = 2 * float(np.median(durs))   # stride events are half-cycles
        if not (c["SPEED_T_MIN"] <= step_T <= c["SPEED_T_MAX"]):
            self.phase_run = 0
            return
        span = c["STEP_PH_CYCLES"] * step_T
        a = [(ts, v) for (ts, v) in self.tbuf if t - ts <= span]
        s = [(ts, v) for (ts, v) in self.sbuf if t - ts <= span]
        # tip and step come from the same gait sample, so they share timestamps;
        # align explicitly anyway rather than assume equal lengths
        common = sorted(set(ts for ts, _ in a) & set(ts for ts, _ in s))
        # COVERAGE gate. A correlation over a handful of surviving samples is
        # not a measurement of the walk, it is a measurement of which frames
        # happened to survive: simulated at 8 fps, 40% frame loss produced a
        # false out-of-step cue where 25% loss did not. Require the window to be
        # mostly filled, judged against the rate the frames are actually
        # arriving rather than an assumed camera rate.
        if len(common) < c["STEP_PH_MIN"]:
            return
        rate = self._frame_rate(t)
        if rate and len(common) < c["STEP_PH_COVER"] * span * rate:
            self.phase_run = 0
            return
        am = dict(a); sm = dict(s)
        x = np.array([am[ts] for ts in common], dtype=float)
        y = np.array([sm[ts] for ts in common], dtype=float)
        if x.std() < 1e-6 or y.std() < 1e-6:
            return
        r = float(np.corrcoef(x, y)[0, 1])
        self.phase_seen = t
        if r > c["STEP_R"]:
            self.phase_run += 1
            if self.phase_run >= c["STEP_PH_RUN"]:
                e = self.db.fire(t, "step", "keep the cane opposite your stepping foot",
                                 r, conf)
                if e:
                    out.append(e)
                    self.phase_run = 0
        else:
            self.phase_run = 0

    def _update_tempo(self, t, conf, out):
        """Sweep tempo against walking tempo, both by autocorrelation.

        Silent unless the gait is actually being tracked: no ankles, no walk,
        an implausible stride period or a step signal that is not periodic all
        mean there is nothing to time the sweep against.
        """
        c = self.c
        if not c.get("SPEED_FEEDBACK") or t < self.speed_next:
            return
        win = c["SPEED_WIN"]
        self.abuf = [(ts, v) for (ts, v) in self.abuf if t - ts <= win]
        self.sbuf = [(ts, v) for (ts, v) in self.sbuf if t - ts <= win]
        self.tbuf = [(ts, v) for (ts, v) in self.tbuf if t - ts <= win]
        if not self.abuf or not self.sbuf:
            return
        if self.abuf[0][0] > t - win * 0.9 or self.sbuf[0][0] > t - win * 0.9:
            return                              # window not filled yet
        self.speed_next = t + c["SPEED_EVAL"]
        # Same coverage gate as the phase test, and for the same reason: an
        # autocorrelation over a window that is mostly holes latches onto a
        # harmonic. Simulated at 8 fps with 40% frame loss that produced a
        # "a bit faster" cue at a ratio of 2.1 for someone sweeping in time.
        rate = self._frame_rate(t)
        if rate and len(self.sbuf) < c["SPEED_COVER"] * win * rate:
            self.speed_run = 0
            return
        pmin, pmax = c["SPEED_PMIN"], c["SPEED_PMAX"]
        step_T, reg = acf_period([ts for ts, _ in self.sbuf],
                                 [v for _, v in self.sbuf], pmin, pmax)
        if step_T is None or reg is None:
            return
        if not (c["SPEED_T_MIN"] <= step_T <= c["SPEED_T_MAX"]) or reg < c["SPEED_REG"]:
            self.speed_run = 0                  # not a walk we can time against
            return
        cane_T, creg = acf_period([ts for ts, _ in self.abuf],
                                  [v for _, v in self.abuf], pmin, pmax)
        if cane_T is None or creg is None:
            return
        if creg < c["SPEED_REG"]:
            # The sweep itself is not cleanly periodic in this window, so its
            # period is whichever harmonic the autocorrelation happened to
            # latch onto. Gating only the gait let exactly this through: on one
            # clip the estimate alternated between a period and its double,
            # producing ratios of 0.46 and 1.93 on a trainee sweeping in time.
            self.speed_run = 0
            return
        ratio = cane_T / step_T
        if ratio < c["SPEED_LO"]:
            self.speed_run = self.speed_run + 1 if self.speed_run >= 0 else 1
            if self.speed_run >= c["SPEED_RUN"]:
                out.append(self.db.fire(t, "speed", "slow down", ratio, conf))
        elif ratio > c["SPEED_HI"]:
            self.speed_run = self.speed_run - 1 if self.speed_run <= 0 else -1
            if self.speed_run <= -c["SPEED_RUN"]:
                out.append(self.db.fire(t, "speed", "a bit faster", ratio, conf))
        else:
            self.speed_run = 0

    def update(self, t, body_angle=None, grip_off=None, conf=1.0, gait=None):
        c = self.c; out = []
        self.frames.append(t)
        self.frames = [x for x in self.frames if t - x <= c["SPEED_WIN"]]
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
        ang = self.ang(body_angle)
        self.abuf.append((t, ang))
        self._update_phase(t, conf, out)
        self._update_tempo(t, conf, out)
        hc = self.sweep.update(t, ang)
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
            # Tempo is judged per frame in _update_tempo against the walk. The
            # turning-point path below is the superseded estimator, kept behind
            # SYNC_SPEED only so the old behaviour can be reproduced.
            self.sweep_durs.append((t, dur))
            self.sweep_durs = [(ts, d) for (ts, d) in self.sweep_durs if t - ts <= c["SYNC_WIN"]]
            strides = [d for (ts, d) in self.strides if t - ts <= c["SYNC_WIN"]]
            sweeps = [d for (ts, d) in self.sweep_durs]
            if c.get("SYNC_SPEED") and len(strides) >= 3 and len(sweeps) >= 3:
                ratio = float(np.median(sweeps)) / float(np.median(strides))
                if ratio < c["SYNC_LO"]:
                    out.append(self.db.fire(t, "speed", "slow down", ratio, conf))
                elif ratio > c["SYNC_HI"]:
                    out.append(self.db.fire(t, "speed", "a bit faster", ratio, conf))
            # drift: turning-point angles should straddle 0 (arc centred on torso)
            self.peaks.append(hc["peak"]); self.peaks = self.peaks[-6:]
            if len(self.peaks) >= 4:
                m = float(np.mean(self.peaks))
                if abs(m) > c["DRIFT_DEG"] * (1 + c["BAND_MARGIN"]):
                    side = "right" if m > 0 else "left"
                    out.append(self.db.fire(t, "drift", f"arc off-centre ({side})", m, conf))
        return [e for e in out if e]


class NearGuidance:
    """Grip-roll technique from the 21-kpt hand landmarks: roll amplitude + rhythm.
    Prefers the 3-D palm tilt when available; falls back to the 2-D knuckle line."""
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
        # std does: >ROLL_STD (100 deg, see pipeline.py) for 2+ consecutive
        # windows, windows >150 deg are tracker glitches.
        hc = self.cyc.update(t, self.roll(u))
        if hc:
            # Half-cycle periods are still tracked: the client's real rhythm rule
            # is cane-tap frequency == STEP frequency (a sweep/walking concern,
            # pending gait footage). Wrist-swing evenness during grip practice
            # is not in the client's checklist, so no cue fires here anymore.
            self.periods.append(hc["dur"]); self.periods = self.periods[-6:]
        return [e for e in out if e]
