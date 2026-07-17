"""CV analysis pipeline (proposal Fig 9) — real implementation.

Sprint 1 shipped this as a stub; this is the Sprint 2 build. Runs on an uploaded
practice clip and returns spoken-cue feedback events.

  sweep : distilled 8-kpt pose student (ONNX) -> body-frame cane angle -> FarGuidance
  hand  : MediaPipe Hands (VIDEO) -> knuckle/palm roll -> NearGuidance

Uses onnxruntime (no torch/ultralytics) so the backend stays light. The 8 kpts are
[L_sh R_sh L_hip R_hip L_wrist R_wrist grip tip]; the sweep pivots about the wrist
nearest the grip (fallback grip). FeedbackEvent shape matches the Sprint 1 contract.
"""
from dataclasses import dataclass, asdict
from pathlib import Path

import numpy as np
import cv2
import onnxruntime as ort

from .guidance import FarGuidance, NearGuidance

MODELS = Path(__file__).parent / "models"
STUDENT = str(MODELS / "cane_body_student.onnx")
HAND_TASK = str(MODELS / "hand_landmarker.task")
SIZE, CONF, VIS = 640, 0.25, 0.3


@dataclass
class FeedbackEvent:
    kind: str        # "roll" | "width" | "speed" | "drift" | "rhythm"
    cue: str         # spoken text, e.g. "a little wider"
    value: float
    confidence: float
    t_ms: int


# ---- lazy singletons (models load once per process) ----
_student = None
_hand = None


def _get_student():
    global _student
    if _student is None:
        _student = ort.InferenceSession(STUDENT, providers=["CPUExecutionProvider"])
    return _student


def _get_hand():
    global _hand
    if _hand is None:
        import mediapipe as mp
        from mediapipe.tasks import python as mpp
        from mediapipe.tasks.python import vision
        _hand = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=mpp.BaseOptions(model_asset_path=HAND_TASK),
            running_mode=vision.RunningMode.VIDEO, num_hands=1,
            min_hand_detection_confidence=0.4, min_tracking_confidence=0.3))
    return _hand


def _letterbox(frame):
    h, w = frame.shape[:2]
    scale = min(SIZE / w, SIZE / h)
    nw, nh = round(w * scale), round(h * scale)
    dx, dy = (SIZE - nw) // 2, (SIZE - nh) // 2
    canvas = np.full((SIZE, SIZE, 3), 114, np.uint8)
    canvas[dy:dy + nh, dx:dx + nw] = cv2.resize(frame, (nw, nh))
    blob = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    return blob.transpose(2, 0, 1)[None], scale, dx, dy


def _decode(out, scale, dx, dy):
    """ONNX (1,29,nA) -> best-conf 8 kpts in original-frame pixels, or None."""
    o = out[0]
    nA = o.shape[1]
    conf = o[4]
    best = int(conf.argmax())
    if conf[best] < CONF:
        return None
    kp = np.empty((8, 3), np.float32)
    for k in range(8):
        kp[k, 0] = (o[5 + 3 * k, best] - dx) / scale
        kp[k, 1] = (o[6 + 3 * k, best] - dy) / scale
        kp[k, 2] = o[7 + 3 * k, best]
    return kp


def _sweep_events(video_path):
    sess = _get_student()
    in_name = sess.get_inputs()[0].name
    guide = FarGuidance()
    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    events, fi = [], -1
    while True:
        ok, f = cap.read()
        if not ok:
            break
        fi += 1
        t = fi / fps
        blob, scale, dx, dy = _letterbox(f)
        kp = _decode(sess.run(None, {in_name: blob})[0], scale, dx, dy)
        body_angle = np.nan
        if kp is not None and all(kp[k, 2] >= VIS for k in (0, 1, 2, 3, 6, 7)):
            sh = (kp[0, :2] + kp[1, :2]) / 2
            hip = (kp[2, :2] + kp[3, :2]) / 2
            grip, tip = kp[6, :2], kp[7, :2]
            wr = [kp[k, :2] for k in (4, 5) if kp[k, 2] >= VIS]
            piv = min(wr, key=lambda w: np.linalg.norm(w - grip)) if wr else grip
            d = hip - sh; d /= np.linalg.norm(d) + 1e-6
            cv = tip - piv; cv /= np.linalg.norm(cv) + 1e-6
            body_angle = float(np.degrees(np.arctan2(d[0] * cv[1] - d[1] * cv[0], d @ cv)))
        for e in guide.update(t, body_angle=body_angle):
            events.append(FeedbackEvent(e["kind"], e["cue"], e["value"], e["confidence"], int(e["t"] * 1000)))
    cap.release()
    return events


def _hand_events(video_path):
    import mediapipe as mp
    hand = _get_hand()
    guide = NearGuidance()
    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    events, fi = [], -1
    while True:
        ok, f = cap.read()
        if not ok:
            break
        fi += 1
        t = fi / fps
        im = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
        res = hand.detect_for_video(im, int(t * 1000))
        roll2d = palm3d = np.nan
        if res.hand_landmarks:
            h = res.hand_landmarks[0]
            H, W = f.shape[:2]
            pts = np.array([[p.x * W, p.y * H] for p in h], np.float32)
            # reject wrist-dragged-onto-cane mis-fits
            if np.linalg.norm(pts[0] - pts[9]) / (np.linalg.norm(pts[5] - pts[17]) + 1e-6) <= 2.5:
                v = pts[17] - pts[5]
                roll2d = float(np.degrees(np.arctan2(v[1], v[0])))
                if res.hand_world_landmarks:
                    wl = np.array([[p.x, p.y, p.z] for p in res.hand_world_landmarks[0]], np.float32)
                    n = np.cross(wl[5] - wl[0], wl[17] - wl[0]); n /= np.linalg.norm(n) + 1e-6
                    palm3d = float(np.degrees(np.arctan2(n[0], n[2])))
        for e in guide.update(t, roll2d=roll2d, palm3d=palm3d):
            events.append(FeedbackEvent(e["kind"], e["cue"], e["value"], e["confidence"], int(e["t"] * 1000)))
    cap.release()
    return events


# ---- live streaming (per-frame, stateful guidance per connection) ----

def new_hand_landmarker():
    """Fresh VIDEO-mode landmarker for one live connection (tracking is stateful)."""
    import mediapipe as mp
    from mediapipe.tasks import python as mpp
    from mediapipe.tasks.python import vision
    return vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_path=HAND_TASK),
        running_mode=vision.RunningMode.VIDEO, num_hands=1,
        min_hand_detection_confidence=0.4, min_tracking_confidence=0.3))


def sweep_live_frame(frame, t: float, guide) -> dict:
    """One sweep frame -> normalized 8 kpts + body angle + events."""
    sess = _get_student()
    in_name = sess.get_inputs()[0].name
    H, W = frame.shape[:2]
    blob, scale, dx, dy = _letterbox(frame)
    kp = _decode(sess.run(None, {in_name: blob})[0], scale, dx, dy)
    body_angle = np.nan
    if kp is not None and all(kp[k, 2] >= VIS for k in (0, 1, 2, 3, 6, 7)):
        sh = (kp[0, :2] + kp[1, :2]) / 2
        hip = (kp[2, :2] + kp[3, :2]) / 2
        grip, tip = kp[6, :2], kp[7, :2]
        wr = [kp[k, :2] for k in (4, 5) if kp[k, 2] >= VIS]
        piv = min(wr, key=lambda w: np.linalg.norm(w - grip)) if wr else grip
        d = hip - sh; d /= np.linalg.norm(d) + 1e-6
        cv = tip - piv; cv /= np.linalg.norm(cv) + 1e-6
        body_angle = float(np.degrees(np.arctan2(d[0] * cv[1] - d[1] * cv[0], d @ cv)))
    events = guide.update(t, body_angle=body_angle)
    out_kp = None
    if kp is not None:
        out_kp = [[round(float(x) / W, 4), round(float(y) / H, 4), round(float(c), 2)]
                  for x, y, c in kp]
    return {"task": "sweep", "t": round(t, 2), "kpts": out_kp,
            "angle": None if np.isnan(body_angle) else round(body_angle, 1),
            "events": events}


def hand_live_frame(frame, t: float, hand, guide) -> dict:
    """One hand frame -> normalized 21 landmarks + roll signals + events."""
    import mediapipe as mp
    im = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
    res = hand.detect_for_video(im, int(t * 1000))
    roll2d = palm3d = np.nan
    lm = None
    if res.hand_landmarks:
        h = res.hand_landmarks[0]
        H, W = frame.shape[:2]
        pts = np.array([[p.x * W, p.y * H] for p in h], np.float32)
        if np.linalg.norm(pts[0] - pts[9]) / (np.linalg.norm(pts[5] - pts[17]) + 1e-6) <= 2.5:
            lm = [[round(p.x, 4), round(p.y, 4)] for p in h]
            v = pts[17] - pts[5]
            roll2d = float(np.degrees(np.arctan2(v[1], v[0])))
            if res.hand_world_landmarks:
                wl = np.array([[p.x, p.y, p.z] for p in res.hand_world_landmarks[0]], np.float32)
                n = np.cross(wl[5] - wl[0], wl[17] - wl[0]); n /= np.linalg.norm(n) + 1e-6
                palm3d = float(np.degrees(np.arctan2(n[0], n[2])))
    events = guide.update(t, roll2d=roll2d, palm3d=palm3d)
    return {"task": "hand", "t": round(t, 2), "lm": lm,
            "roll": None if np.isnan(roll2d) else round(roll2d, 1),
            "events": events}


def analyse_video(video_path: str, task_type: str) -> list[dict]:
    """Analyse a full practice clip; return feedback events (dicts) ordered by time."""
    if task_type == "sweep":
        events = _sweep_events(video_path)
    elif task_type == "hand":
        events = _hand_events(video_path)
    else:
        raise ValueError("task_type must be 'hand' or 'sweep'")
    events.sort(key=lambda e: e.t_ms)
    return [asdict(e) for e in events]
