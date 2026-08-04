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

from app.cv.pipeline import _geometry, _step_signals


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
        assert step == pytest.approx(0.2, abs=0.01)     # (300-280)/torso 100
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
