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

from app.cv.guidance import CONFIG, EMA, Unwrap, Reversal, _Debounce, FarGuidance, NearGuidance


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
    """Tempo feedback is postponed entirely (decision 2026-08-06): the
    synchronised judgement awaits a redesign and a calibrated exemplar, and
    the absolute bands fired on brisk stationary practice. No speed cue may
    fire under any condition until SPEED_FEEDBACK is turned back on."""

    def test_fast_sweep_is_silent(self):
        ev = run_far(triangle(-22, 22, half_period=0.4))
        assert "speed" not in kinds(ev)

    def test_slow_sweep_is_silent(self):
        ev = run_far(triangle(-22, 22, half_period=2.0, cycles=3))
        assert "speed" not in kinds(ev)

    def test_reenabled_absolute_band_still_works(self):
        import copy
        cfg = copy.deepcopy(CONFIG); cfg["SPEED_FEEDBACK"] = True
        g = FarGuidance(cfg)
        ev = []
        for t, x in triangle(-22, 22, half_period=0.4):
            ev += g.update(t, body_angle=x)
        assert "slow down" in cues(ev)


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
    """Speed is judged against the walk when strides are available (the
    client's written ideal: one tap per step; his good clips ratio 1.02-1.07).
    The absolute clock bands apply only when standing still."""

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

    def test_walking_never_produces_speed_cues_while_postponed(self):
        # Decision 2026-08-06: every client clip sits at tempo ratio ~1 and no
        # speed-fault exemplar exists, so speed judgement while walking is
        # postponed entirely — fast, slow or matched, the walk stays silent.
        for sweep_half, stride_half in ((0.5, 0.5), (1.5, 0.5), (0.25, 0.75)):
            ev = self._walk(sweep_half=sweep_half, stride_half=stride_half)
            # before the first stride lands the system cannot know a walk has
            # begun, so ignore that boot window; once strides exist, silence.
            after = [e for e in ev if e["t"] > 2 * stride_half + 0.5]
            assert "speed" not in kinds(after), (sweep_half, stride_half)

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
