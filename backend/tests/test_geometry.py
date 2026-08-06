"""Unit tests for the keypoint-geometry helpers (app/cv/pipeline.py).

    pytest backend/tests/test_geometry.py

Keypoint arrays are hand-built (image coords: x right, y down) so every
derived quantity has a known closed-form value. Schema (14 kpts):
0 L_sh 1 R_sh 2 L_hip 3 R_hip 4 L_wrist 5 R_wrist 6 grip 7 tip
8 L_elbow 9 R_elbow 10 L_sh_edge 11 R_sh_edge 12 L_ankle 13 R_ankle
"""
import numpy as np
import pytest

import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.cv.pipeline import _geometry, _step_signals, _decode


def make_kp():
    kp = np.zeros((14, 3), dtype=np.float32)
    kp[:, 2] = 0.9
    kp[0] = (100, 100, 0.9)   # shoulders
    kp[1] = (140, 100, 0.9)
    kp[2] = (100, 200, 0.9)   # hips
    kp[3] = (140, 200, 0.9)
    kp[4] = (90, 190, 0.9)    # wrists
    kp[5] = (150, 190, 0.9)
    kp[6] = (152, 195, 0.9)   # grip (right hand)
    kp[7] = (180, 260, 0.9)   # tip, low and to the image-right
    kp[8] = (95, 150, 0.9)    # elbows
    kp[9] = (145, 150, 0.9)
    kp[10] = (95, 100, 0.9)   # shoulder edges (norm width = 50 px)
    kp[11] = (145, 100, 0.9)
    kp[12] = (105, 300, 0.9)  # ankles
    kp[13] = (135, 280, 0.9)
    return kp


class TestGeometry:
    def test_angle_and_grip_offset_known_values(self):
        angle, grip_off = _geometry(make_kp())
        assert np.isfinite(angle) and abs(angle) < 90
        # grip 32 px right of the hip midline / 50 px edge width
        assert grip_off == pytest.approx(0.64, abs=0.01)

    def test_mirrored_tip_flips_angle_sign(self):
        kp = make_kp()
        a1, _ = _geometry(kp)
        kp[7, 0] = 2 * 120 - kp[7, 0]      # mirror tip about the hip midline
        kp[6, 0] = 2 * 120 - kp[6, 0]      # mirror grip too
        kp[4], kp[5] = kp[5].copy(), kp[4].copy()
        a2, _ = _geometry(kp)
        assert np.sign(a1) == -np.sign(a2) != 0

    def test_missing_hips_returns_nan(self):
        kp = make_kp()
        kp[2, 2] = 0.0                     # left hip lost
        angle, grip_off = _geometry(kp)
        assert np.isnan(angle) and np.isnan(grip_off)

    def test_shoulderless_fallback_still_works(self):
        kp = make_kp()
        kp[0, 2] = kp[1, 2] = 0.0          # client films close: shoulders cut off
        angle, _ = _geometry(kp)
        assert np.isfinite(angle)


class TestStepSignals:
    def test_known_values(self):
        step, lat_l, lat_r, tip = _step_signals(make_kp())
        assert step == pytest.approx(0.5, abs=0.01)     # (300-280)/hip width 40
        assert lat_l == pytest.approx(-0.3, abs=0.01)   # (105-120)/50
        assert lat_r == pytest.approx(0.3, abs=0.01)
        assert tip == pytest.approx(1.2, abs=0.01)      # (180-120)/50

    def test_low_ankle_confidence_returns_none(self):
        kp = make_kp()
        kp[12, 2] = 0.2                    # below the 0.5 ankle gate
        assert _step_signals(kp) is None

    def test_twelve_keypoint_model_returns_none(self):
        assert _step_signals(make_kp()[:12]) is None    # student12 has no ankles

    def test_none_input_returns_none(self):
        assert _step_signals(None) is None


class TestPivotLock:
    """The wrist the cane pivots about must not flip frame to frame: the two
    wrists are a shoulder-width apart, so a flip swings the measured cane angle
    and the width/speed rules read it as motion."""

    def _kp(self, l_wrist_x, r_wrist_x, grip_x):
        kp = make_kp()
        kp[4, 0], kp[5, 0], kp[6, 0] = l_wrist_x, r_wrist_x, grip_x
        return kp

    def test_holds_its_choice_while_the_wrists_are_close(self):
        from app.cv.pipeline import PivotLock
        lock = PivotLock()
        first = lock.pick(self._kp(118, 122, 121), 0.0)   # right wrist marginally closer
        idx = lock.idx
        for i in range(1, 20):                            # jitter flips which is nearest
            kp = self._kp(118 + (i % 2) * 6, 122 - (i % 2) * 6, 121)
            lock.pick(kp, i * 0.04)                       # all within one second
            assert lock.idx == idx
        assert first is not None

    def test_switches_when_the_other_wrist_is_clearly_closer(self):
        from app.cv.pipeline import PivotLock
        lock = PivotLock()
        lock.pick(self._kp(90, 150, 148), 0.0)            # right wrist holds the cane
        assert lock.idx == 5
        lock.pick(self._kp(150, 90, 148), 1.5)            # hand swapped, past the relock
        assert lock.idx == 4

    def test_falls_back_to_the_grip_when_no_wrist_is_visible(self):
        from app.cv.pipeline import PivotLock
        import numpy as np
        kp = make_kp()
        kp[4, 2] = kp[5, 2] = 0.0
        assert np.allclose(PivotLock().pick(kp, 0.0), kp[6, :2])

    def test_geometry_uses_the_supplied_pivot(self):
        from app.cv.pipeline import _geometry
        kp = make_kp()
        a_auto, _ = _geometry(kp)
        a_left, _ = _geometry(kp, kp[4, :2])              # force the far wrist
        assert a_auto != a_left


class TestDecodeGate:
    """_decode's detection gate is overridable per model.

    A hand inside a far-view grip crop is a much smaller, blurrier target than a
    whole person, so hand21 runs at a lower bar than the pose student: measured
    on the rolling test clip, 0.25 decoded 41% of frames and 0.10 decoded 49%
    with an identical roll signal (std 96 either way).
    """

    @staticmethod
    def _out(conf, nk=2):
        o = np.zeros((1, 5 + 3 * nk, 1), np.float32)
        o[0, 4, 0] = conf
        return o

    def test_default_gate_rejects_below_conf(self):
        from app.cv.pipeline import CONF
        assert _decode(self._out(CONF - 0.01), 1.0, 0, 0, nk=2) is None

    def test_override_accepts_what_the_default_would_reject(self):
        from app.cv.pipeline import CONF
        low = self._out(CONF - 0.05)
        assert _decode(low, 1.0, 0, 0, nk=2) is None
        assert _decode(low, 1.0, 0, 0, nk=2, conf=0.01) is not None

    def test_override_still_rejects_below_itself(self):
        assert _decode(self._out(0.02), 1.0, 0, 0, nk=2, conf=0.10) is None
