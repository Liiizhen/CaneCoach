"""Unit tests for the rules layer (app/cv/guidance.py) — pure functions, no I/O.

    pytest backend/tests/test_guidance.py

Each guidance class is driven with synthetic signals shaped like the real
per-frame inputs (smooth oscillations with known amplitude/period), so every
cue band — and the silences between them — is asserted deterministically.
"""
import numpy as np
import pytest

import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.cv.guidance import (CONFIG, EMA, Unwrap, Reversal, _Debounce, FarGuidance,
                             NearGuidance, acf_period)


def triangle(lo, hi, half_period, dt=0.05, cycles=6, start=0.0):
    """(t, x) samples of a triangle wave lo->hi->lo... starting at the midpoint."""
    out = []
    t = start
    x = (lo + hi) / 2
    step = (hi - lo) / (half_period / dt)
    direction = 1
    for _ in range(int(cycles * 2 * half_period / dt)):
        out.append((t, x))
        x += direction * step
        if x >= hi:
            x, direction = hi, -1
        elif x <= lo:
            x, direction = lo, 1
        t += dt
    return out


def run_far(samples, **kw):
    g = FarGuidance()
    events = []
    for t, x in samples:
        events += g.update(t, body_angle=x, **kw)
    return events


def kinds(events):
    return {e["kind"] for e in events}


def cues(events):
    return [e["cue"] for e in events]


# ---------------------------------------------------------------- primitives

class TestEMA:
    def test_smooths_toward_input(self):
        e = EMA(0.5)
        assert e(10.0) == 10.0            # first sample passes through
        assert e(20.0) == 15.0            # 0.5*20 + 0.5*10

    def test_ignores_none_and_nan(self):
        e = EMA(0.5)
        e(10.0)
        assert e(None) == 10.0            # holds last value
        assert e(float("nan")) == 10.0


class TestUnwrap:
    def test_continuous_through_wrap(self):
        u = Unwrap()
        u(170.0)
        assert u(-170.0) == pytest.approx(190.0)   # +20 deg, not -340

    def test_nan_passthrough(self):
        assert Unwrap()(float("nan")) is None


class TestReversal:
    def test_emits_half_cycles_with_amp_dur_side(self):
        r = Reversal(db=8.0)
        events = [ev for t, x in triangle(-30, 30, half_period=0.5) if (ev := r.update(t, x))]
        assert len(events) >= 8
        for ev in events[1:]:             # first half-cycle spans the bootstrap
            assert ev["amp"] == pytest.approx(60, abs=6)
            assert ev["dur"] == pytest.approx(0.5, abs=0.1)
            assert ev["side"] in (-1, 1)

    def test_deadband_swallows_jitter(self):
        r = Reversal(db=8.0)
        rng = np.random.default_rng(0)
        for i in range(200):              # +/-3 deg noise never crosses the 8 deg band
            assert r.update(i * 0.05, float(rng.uniform(-3, 3))) is None

    def test_none_input_is_ignored(self):
        r = Reversal(db=8.0)
        assert r.update(0.0, None) is None


class TestDebounce:
    def test_cooldown_suppresses_same_kind(self):
        db = _Debounce(cooldown=2.0)
        assert db.fire(0.0, "width", "c", 1, 1) is not None
        assert db.fire(1.0, "width", "c", 1, 1) is None       # inside cooldown
        assert db.fire(2.5, "width", "c", 1, 1) is not None   # after cooldown

    def test_kinds_are_independent(self):
        db = _Debounce(cooldown=2.0)
        db.fire(0.0, "width", "c", 1, 1)
        assert db.fire(0.1, "speed", "c", 1, 1) is not None


# ------------------------------------------------------------- FarGuidance

class TestSweepWidth:
    def test_narrow_arc_cues_wider(self):
        ev = run_far(triangle(-9, 9, half_period=1.0))         # ~18 deg swing < ANG_LO
        assert "sweep a little wider" in cues(ev)

    def test_good_arc_is_silent(self):
        ev = run_far(triangle(-22, 22, half_period=1.0))       # ~40 deg swing in band
        assert kinds(ev) == set()

    def test_wide_arc_cues_narrower(self):
        ev = run_far(triangle(-45, 45, half_period=1.0))       # ~80 deg swing > ANG_HI
        assert "narrower arc" in cues(ev)


class TestSweepSpeed:
    """Tempo is judged as the ratio of the sweep period to the walking period,
    both estimated by autocorrelation (guidance.acf_period).

    The band is calibrated only against correctly-paced footage — no labelled
    too-fast or too-slow clip exists — so these tests pin the two things that
    can be checked without one: that a trainee sweeping in time is never cued,
    and that the estimator responds in the right direction and magnitude when
    it is driven off tempo synthetically.
    """

    @staticmethod
    def walk(cane_T, step_T, dur=24.0, fps=30.0, cfg=None):
        """A synthetic walker: sinusoidal sweep and gait with chosen periods."""
        import copy
        g = FarGuidance(cfg or copy.deepcopy(CONFIG))
        ev = []
        for i in range(int(dur * fps)):
            t = i / fps
            gait = (1.2 * np.sin(2 * np.pi * t / step_T), -0.3, 0.3,
                    0.5 * np.sin(2 * np.pi * t / cane_T))
            ev += g.update(t, body_angle=35 * np.sin(2 * np.pi * t / cane_T),
                           grip_off=0.0, gait=gait)
        return [e for e in ev if e["kind"] == "speed"]

    def test_in_time_is_silent(self):
        assert self.walk(1.5, 1.5) == []

    def test_just_inside_the_band_is_silent(self):
        assert self.walk(1.40, 1.5) == []            # ratio 0.93
        assert self.walk(1.60, 1.5) == []            # ratio 1.07

    def test_sweeping_too_fast_cues_slow_down(self):
        ev = self.walk(1.15, 1.5)                     # ratio 0.77
        assert ev and ev[0]["cue"] == "slow down"

    def test_sweeping_too_slow_cues_faster(self):
        ev = self.walk(1.9, 1.5)                      # ratio 1.27
        assert ev and ev[0]["cue"] == "a bit faster"

    def test_half_rate_sweep_is_caught(self):
        """A 3 s sweep against a 1.5 s stride. The window must be at least twice
        the longest period the rule claims to see, which is why SPEED_WIN is 6 s
        and not 4 s — at 4 s this fault is silently missed."""
        ev = self.walk(3.0, 1.5)
        assert ev and ev[0]["cue"] == "a bit faster"

    def test_no_gait_no_tempo_cue(self):
        """Stationary practice has no walk to time against, so tempo stays silent
        however fast the sweep is."""
        ev = run_far(triangle(-22, 22, half_period=0.3, cycles=20))
        assert "speed" not in kinds(ev)

    def test_irregular_gait_is_gated_out(self):
        """A step signal that is not periodic (fragmented ankle detection) must
        not produce a tempo verdict — its period is whatever the autocorrelation
        latched onto. This was the source of every false tempo cue in the
        labelled set."""
        rng = np.random.default_rng(0)
        import copy
        g = FarGuidance(copy.deepcopy(CONFIG))
        ev = []
        for i in range(int(24 * 30)):
            t = i / 30
            gait = (float(rng.normal(0, 1.2)), -0.3, 0.3, 0.5 * np.sin(2 * np.pi * t / 0.8))
            ev += g.update(t, body_angle=35 * np.sin(2 * np.pi * t / 0.8),
                           grip_off=0.0, gait=gait)
        assert "speed" not in kinds(ev)

    def test_disabling_the_flag_silences_tempo(self):
        import copy
        cfg = copy.deepcopy(CONFIG); cfg["SPEED_FEEDBACK"] = False
        assert self.walk(1.15, 1.5, cfg=cfg) == []


class TestOutOfStepPhase:
    """Out of step is detected as a phase relationship: the cane TIP's lateral
    offset correlated against the step signal over one walking cycle.

    The client's definition is that correlation stated in words — the tip
    should be opposite the stepping foot — so walking in step puts the two in
    opposition and the fault puts them in phase. On the labelled clips the two
    out-of-step recordings measure +0.79 and the highest of the other twenty
    is +0.21.

    This replaced counting same-side step events, which needed four consecutive
    same-side strides to stay clean and fired on two clips whose side readings
    are a coin flip when loosened to two.
    """

    @staticmethod
    def walk(in_step, T=1.5, dur=20.0, fps=30.0, cfg=None, noise=0.0, seed=0,
             quarter=False):
        """A synthetic walker.

        in_step=True puts the tip opposite the stepping foot (tip anti-phase
        with the step signal); False puts it on the same side.
        """
        import copy
        rng = np.random.default_rng(seed)
        g = FarGuidance(cfg or copy.deepcopy(CONFIG))
        phase = np.pi / 2 if quarter else (np.pi if in_step else 0.0)
        ev = []
        for i in range(int(dur * fps)):
            t = i / fps
            step = 1.2 * np.sin(2 * np.pi * t / T)
            tip = 0.8 * np.sin(2 * np.pi * t / T + phase) + noise * rng.normal()
            ev += g.update(t, body_angle=-35 * np.sin(2 * np.pi * t / T + phase),
                           grip_off=0.0, gait=(step, -0.3, 0.3, tip))
        return [e for e in ev if e["kind"] == "step"]

    def test_in_step_is_silent(self):
        assert self.walk(in_step=True) == []

    def test_out_of_step_is_cued(self):
        ev = self.walk(in_step=False)
        assert ev and "opposite your stepping foot" in ev[0]["cue"]

    def test_quarter_phase_is_not_cued(self):
        """Halfway between in and out of step the correlation is near zero, which
        is not evidence of a fault — the cue needs clear agreement."""
        assert self.walk(in_step=False, quarter=True) == []

    def test_cue_arrives_within_a_few_seconds(self):
        assert self.walk(in_step=False)[0]["t"] < 5.0

    def test_noise_does_not_manufacture_a_fault(self):
        assert self.walk(in_step=True, noise=0.5) == []

    def test_no_gait_no_verdict(self):
        """Without ankles there is nothing to be in step with."""
        ev = run_far(triangle(-22, 22, half_period=0.75, cycles=14))
        assert "step" not in kinds(ev)

    def test_implausible_stride_period_is_gated(self):
        """A 0.3 s 'stride' is not walking; the detector must not judge against it."""
        assert self.walk(in_step=False, T=0.3) == []

    def test_event_counter_covers_the_phase_detector(self):
        """The phase test needs the tip AND the gait. With the phase path off,
        counting same-side strides still catches the fault."""
        import copy
        cfg = copy.deepcopy(CONFIG); cfg["STEP_PHASE"] = False; cfg["STEP_BAD"] = 2
        assert self.walk(in_step=False, cfg=cfg)

    def test_survives_a_dropping_live_stream(self):
        """Live streaming self-paces near 8 fps and loses frames. Correct
        technique must stay silent through that, and the fault must still cue.

        The coverage gate exists for this: a correlation over a handful of
        surviving samples measures which frames survived, not the walk. The
        arrival rate behind it is counted from EVERY frame, not from the frames
        that produced a gait reading — those thin out together with the losses.
        """
        import copy
        rng = np.random.default_rng(3)

        def stream(in_step, drop, fps=8.0, dur=30.0):
            g = FarGuidance(copy.deepcopy(CONFIG))
            phase = np.pi if in_step else 0.0
            ev, t = [], 0.0
            for _ in range(int(dur * fps)):
                t += (1 / fps) * (1 + 0.12 * rng.normal())
                step = 1.2 * np.sin(2 * np.pi * t / 1.5) + 0.15 * rng.normal()
                tip = 0.8 * np.sin(2 * np.pi * t / 1.5 + phase) + 0.15 * rng.normal()
                lost = rng.random() < drop
                gait = None if lost else (step, -0.3, 0.3, tip)
                ang = np.nan if lost else -35 * np.sin(2 * np.pi * t / 1.5 + phase)
                ev += g.update(t, body_angle=ang, grip_off=0.0, gait=gait)
            return [e for e in ev if e["kind"] in ("step", "speed")]

        for drop in (0.0, 0.25, 0.40):
            assert stream(in_step=True, drop=drop) == [], f"false cue at {drop:.0%} loss"
        assert stream(in_step=False, drop=0.25), "fault missed at 25% loss"


class TestAcfPeriod:
    """The period estimator itself. It replaced turning-point timing because a
    single missed reversal doubles that estimate; on the labelled clips the
    turning-point ratio scattered over 0.69-1.48 where autocorrelation held 1.00."""

    @staticmethod
    def sample(period, dur=12.0, fps=30.0, noise=0.0, seed=0):
        rng = np.random.default_rng(seed)
        t = np.arange(0, dur, 1 / fps)
        x = np.sin(2 * np.pi * t / period) + noise * rng.normal(size=len(t))
        return list(t), list(x)

    @pytest.mark.parametrize("period", [0.8, 1.2, 1.5, 2.0])
    def test_recovers_a_clean_period(self, period):
        t, x = self.sample(period)
        est, peak = acf_period(t, x, 0.35, 4.0)
        assert est == pytest.approx(period, rel=0.05)
        assert peak > 0.8

    def test_noise_lowers_the_peak_height(self):
        _, clean = acf_period(*self.sample(1.5), 0.35, 4.0)
        _, noisy = acf_period(*self.sample(1.5, noise=2.0), 0.35, 4.0)
        assert noisy < clean

    def test_flat_signal_has_no_period(self):
        t = list(np.arange(0, 8, 1 / 30))
        assert acf_period(t, [1.0] * len(t), 0.35, 4.0) == (None, None)

    def test_too_few_samples_returns_none(self):
        assert acf_period([0.0, 0.1], [0.0, 1.0], 0.35, 4.0) == (None, None)

    def test_survives_a_detection_gap(self):
        """Frames drop out; the estimator resamples onto a uniform grid rather
        than treating the gap as signal."""
        t, x = self.sample(1.5)
        keep = [i for i in range(len(t)) if not (90 <= i < 120)]
        est, _ = acf_period([t[i] for i in keep], [x[i] for i in keep], 0.35, 4.0)
        assert est == pytest.approx(1.5, rel=0.08)


class TestParamsFile:
    """Thresholds are overridable from params.json so the client can retune
    without touching code."""

    def test_config_matches_the_shipped_params_file(self):
        import json, os
        path = os.path.join(os.path.dirname(__file__), "..", "app", "cv", "params.json")
        with open(path) as fh:
            data = json.load(fh)
        for k, v in data.items():
            if k.startswith("_"):
                continue
            assert k in CONFIG, f"params.json sets unknown key {k}"
            assert CONFIG[k] == v, f"{k}: params.json says {v}, CONFIG has {CONFIG[k]}"

    def test_overlay_ignores_unknown_and_comment_keys(self):
        cfg = {"ANG_LO": 27.0}
        import json, tempfile, os
        from app.cv.guidance import _load_params
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump({"_note": "hi", "ANG_LO": 30.0, "NOT_A_KEY": 1}, fh)
            name = fh.name
        os.environ["CANECOACH_PARAMS"] = name
        try:
            out = _load_params(dict(cfg))
            assert out["ANG_LO"] == 30.0 and "NOT_A_KEY" not in out
        finally:
            del os.environ["CANECOACH_PARAMS"]
            os.unlink(name)

    def test_missing_file_keeps_defaults(self):
        import os
        from app.cv.guidance import _load_params
        os.environ["CANECOACH_PARAMS"] = "/nonexistent/params.json"
        try:
            assert _load_params({"ANG_LO": 27.0})["ANG_LO"] == 27.0
        finally:
            del os.environ["CANECOACH_PARAMS"]


class TestDrift:
    def test_off_centre_arc_cues_drift_with_side(self):
        ev = run_far(triangle(5, 45, half_period=1.0))         # peaks straddle +25, not 0
        drift = [e for e in ev if e["kind"] == "drift"]
        assert drift and "right" in drift[0]["cue"]

    def test_centred_arc_no_drift(self):
        ev = run_far(triangle(-22, 22, half_period=1.0))
        assert "drift" not in kinds(ev)


class TestHandMidline:
    def test_offset_grip_cues_hand(self):
        g = FarGuidance()
        ev = []
        for i in range(40):
            ev += g.update(i * 0.1, grip_off=0.6)              # > HAND_OFF after EMA
        assert "move your hand to the midline" in cues(ev)

    def test_centred_grip_silent(self):
        g = FarGuidance()
        ev = []
        for i in range(40):
            ev += g.update(i * 0.1, grip_off=0.05)
        assert ev == []

    def test_nan_inputs_never_crash_or_cue(self):
        g = FarGuidance()
        ev = []
        for i in range(20):
            ev += g.update(i * 0.1, body_angle=float("nan"), grip_off=float("nan"))
        assert ev == []


# ------------------------------------------------------- out-of-step (gait)

def gait_samples(tip_follows_stepping_foot, cycles=8, dt=0.05, half_period=0.4):
    """Synthetic gait: step signal oscillates +/-0.4. peak side > 0 => the left
    foot is forward. Out-of-step technique means the tip is on the SAME side as
    the stepping foot at that moment."""
    samples = []
    for t, s in triangle(-0.4, 0.4, half_period=half_period, dt=dt, cycles=cycles):
        # a person's left foot appears on the image RIGHT, so its lateral is +
        planted_lat = 0.3 if s > 0 else -0.3
        tip = planted_lat if tip_follows_stepping_foot else -planted_lat
        samples.append((t, (s, 0.3, -0.3, tip)))
    return samples


class TestOutOfStep:
    def test_out_of_step_gait_cues(self):
        g = FarGuidance()
        ev = []
        for t, gait in gait_samples(tip_follows_stepping_foot=True):
            ev += g.update(t, gait=gait)
        step = [e for e in ev if e["kind"] == "step"]
        assert step and step[0]["cue"] == "keep the cane opposite your stepping foot"

    def test_correct_gait_is_silent(self):
        g = FarGuidance()
        ev = []
        for t, gait in gait_samples(tip_follows_stepping_foot=False):
            ev += g.update(t, gait=gait)
        assert "step" not in kinds(ev)

    def test_no_gait_signal_is_silent(self):
        g = FarGuidance()
        ev = []
        for i in range(100):
            ev += g.update(i * 0.05, gait=None)                # feet out of frame
        assert ev == []

    def test_ambiguous_sides_are_skipped(self):
        g = FarGuidance()
        ev = []
        for t, (s, ll, lr, tip) in gait_samples(True):
            ev += g.update(t, gait=(s, 0.01, -0.01, 0.0))      # everything near centre
        assert "step" not in kinds(ev)


# ------------------------------------------------------------ NearGuidance

def drive_near(amplitude_deg, seconds=6.0, hz=10.0, period=0.5):
    """Sinusoidal knuckle-line roll of a given amplitude."""
    g = NearGuidance()
    ev = []
    n = int(seconds * hz)
    for i in range(n):
        t = i / hz
        roll = amplitude_deg * np.sin(2 * np.pi * t / period)
        ev += g.update(t, roll2d=float(roll))
    return ev


class TestRoll:
    def test_sustained_hard_rolling_cues(self):
        ev = drive_near(amplitude_deg=110)                     # window std in (60, 150]
        assert "do not roll your wrist" in cues(ev)

    def test_steady_hand_is_silent(self):
        ev = drive_near(amplitude_deg=20)                      # std well under 60
        assert ev == []

    def test_glitch_windows_do_not_cue(self):
        # absurd amplitude -> window std > 150 deg = tracker glitch, not motion
        ev = drive_near(amplitude_deg=300)
        assert "do not roll your wrist" not in cues(ev)

    def test_sign_flip_jump_does_not_crash(self):
        g = NearGuidance()
        g.update(0.0, roll2d=10.0)
        assert g.update(0.1, roll2d=-175.0) == []              # ROLL_JUMP gate


class TestStepEventGating:
    """Regression: keypoint jitter used to fill the step window, so a walk that
    alternates correctly was cued as out of step (found on the client's
    'arc too wide left / too narrow right' clip, which is not a gait fault)."""

    def test_jitter_sized_reversals_are_not_steps(self):
        g = FarGuidance()
        ev = []
        # amplitude 0.3 (< STEP_AMP) at a fast cadence: real signal shape, but
        # far too small and quick to be a stride
        for t, s in triangle(-0.15, 0.15, half_period=0.15, cycles=20):
            ev += g.update(t, gait=(s, -0.3, 0.3, (-0.3 if s > 0 else 0.3)))
        assert "step" not in kinds(ev)

    def test_mid_swing_events_are_skipped(self):
        g = FarGuidance()
        ev = []
        # strides are real, but the tip is crossing the midline: no side to judge
        for t, s in gait_samples(tip_follows_stepping_foot=True, half_period=0.5):
            step, ll, lr, _ = s
            ev += g.update(t, gait=(step, ll, lr, 0.02))
        assert "step" not in kinds(ev)

    def test_one_odd_stride_does_not_convict_a_good_walk(self):
        g = FarGuidance()
        ev = []
        for i, (t, s) in enumerate(gait_samples(tip_follows_stepping_foot=False, half_period=0.5)):
            step, ll, lr, tip = s
            if i % 97 == 0:                     # occasional mis-detected side
                tip = -tip
            ev += g.update(t, gait=(step, ll, lr, tip))
        assert "step" not in kinds(ev)


class TestBandMargin:
    """A value sitting on a band edge is a coin flip, not a fault: coaching a
    trainee whose sweep is 26.7 deg against a 27 deg band is worse than silence
    (found on the client's own good-technique clips)."""

    def test_borderline_width_is_not_cued(self):
        # swings of ~26 deg: inside the 27 deg band but within its margin
        ev = run_far(triangle(-13.4, 13.4, half_period=1.0, dt=0.02))
        assert "width" not in kinds(ev)

    def test_just_past_the_margin_is_cued(self):
        ev = run_far(triangle(-13.0, 13.0, half_period=1.0, dt=0.02))
        assert "sweep a little wider" in cues(ev)

    def test_clearly_narrow_width_is_still_cued(self):
        ev = run_far(triangle(-10, 10, half_period=1.0))
        assert "sweep a little wider" in cues(ev)

    def test_borderline_speed_is_not_cued(self):
        ev = run_far(triangle(-22, 22, half_period=CONFIG["T_FAST"] * 0.97))
        assert "speed" not in kinds(ev)


class TestStrideSynchronisedSpeed:
    """The superseded turning-point tempo path, kept behind SYNC_SPEED so the
    old behaviour can still be reproduced when comparing estimators. The rule
    that ships is the autocorrelation ratio (TestSweepSpeed)."""

    def _walk(self, sweep_half, stride_half, seconds=12.0, dt=0.02):
        g = FarGuidance()
        ev = []
        ang = triangle(-22, 22, half_period=sweep_half, dt=dt,
                       cycles=int(seconds / (2 * sweep_half)) + 1)
        stp = triangle(-0.4, 0.4, half_period=stride_half, dt=dt,
                       cycles=int(seconds / (2 * stride_half)) + 1)
        for (t, a), (_, s) in zip(ang, stp):         # same dt: align by index
            planted = 0.3 if s > 0 else -0.3
            gait = (s, 0.3, -0.3, -planted)          # tip opposite: gait is clean
            ev += g.update(t, body_angle=a, gait=gait)
        return ev

    def test_matched_tempo_stays_silent(self):
        # One sweep per stride is the client's written ideal, so a walk whose
        # sweep and stride periods agree must never be cued.
        ev = self._walk(sweep_half=0.75, stride_half=0.75, seconds=16.0)
        assert "speed" not in kinds(ev)

    def test_mismatched_tempo_is_cued_by_the_ratio_rule(self):
        # The turning-point path (SYNC_SPEED) stays off; the cue below comes
        # from the autocorrelation ratio rule, which is what ships.
        ev = self._walk(sweep_half=1.5, stride_half=0.5, seconds=16.0)
        assert "a bit faster" in cues(ev)

    def test_sync_rule_still_works_when_reenabled(self):
        # the postponed implementation stays testable behind its flags
        import copy
        from app.cv.guidance import CONFIG as _C
        cfg = copy.deepcopy(_C); cfg["SYNC_SPEED"] = True; cfg["SPEED_FEEDBACK"] = True
        g = FarGuidance(cfg)
        ev = []
        ang = triangle(-22, 22, half_period=1.5, dt=0.02, cycles=5)
        stp = triangle(-0.4, 0.4, half_period=0.5, dt=0.02, cycles=15)
        for (t, a), (_, s2) in zip(ang, stp):
            planted = 0.3 if s2 > 0 else -0.3
            ev += g.update(t, body_angle=a, gait=(s2, 0.3, -0.3, -planted))
        assert "a bit faster" in cues(ev)

    def test_standing_still_is_also_silent(self):
        ev = run_far(triangle(-22, 22, half_period=0.4))
        assert "speed" not in kinds(ev)
