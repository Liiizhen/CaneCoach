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

import os
import numpy as np
import cv2
import onnxruntime as ort

from .guidance import FarGuidance, NearGuidance

MODELS = Path(__file__).parent / "models"
# STUDENT_ONNX/STUDENT_SIZE env vars allow A/B-testing lighter variants
# (e.g. the 320-input INT8 export) without touching the default deployment.
STUDENT = os.environ.get("STUDENT_ONNX", str(MODELS / "cane_body_student.onnx"))   # v2: 12 kpts
HAND21 = str(MODELS / "hand21.onnx")               # crop-level 21-kpt hand (roll analysis)
HAND_TASK = str(MODELS / "hand_landmarker.task")
CANE_GRIP = str(MODELS / "cane_grip.onnx")
RTMDET_HAND = str(MODELS / "rtmdet_hand.onnx")
RTMPOSE_HAND = str(MODELS / "rtmpose_hand.onnx")
SIZE, CONF, VIS = int(os.environ.get("STUDENT_SIZE", "640")), 0.25, 0.3
HSIZE = 448                                        # hand21 input size
# far-view wrist-rolling: knuckle-angle std inside a window (calibrated:
# good clips <=23deg, rolling clip 128deg)
# ROLL_STD raised 60->100 after a second filming setup: baseline knuckle-line
# jitter there sits at 55-93 deg (different hand scale/lighting) while genuine
# rolling reads 104-142 on both setups. 100 separates the populations.
ROLL_WIN, ROLL_STD = 3.0, 100.0
ROLL_STD_NOISE = 150.0      # a wrist cannot oscillate this fast: window is a tracker glitch
ROLL_MIN_WIN = 2            # rolling must stay hot for consecutive windows (spikes are noise)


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
_cane = None


def _get_cane():
    global _cane
    if _cane is None:
        _cane = ort.InferenceSession(CANE_GRIP, providers=["CPUExecutionProvider"])
    return _cane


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
            running_mode=vision.RunningMode.VIDEO, num_hands=2,
            min_hand_detection_confidence=0.4, min_tracking_confidence=0.3))
    return _hand


def _letterbox(frame, size=None):
    # size defaults to the student model's input; other models (e.g. the 640
    # cane_grip anchor) must pass their own or a smaller STUDENT_SIZE breaks them
    size = size or SIZE
    h, w = frame.shape[:2]
    scale = min(size / w, size / h)
    nw, nh = round(w * scale), round(h * scale)
    dx, dy = (size - nw) // 2, (size - nh) // 2
    canvas = np.full((size, size, 3), 114, np.uint8)
    canvas[dy:dy + nh, dx:dx + nw] = cv2.resize(frame, (nw, nh))
    blob = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    return blob.transpose(2, 0, 1)[None], scale, dx, dy


def _decode(out, scale, dx, dy, nk=None, conf=None):
    """ONNX (1, 5+3*nk, nA) -> best-conf nk kpts in original-frame pixels, or None.

    nk defaults to whatever the model output carries ((C-5)//3), so the student
    can swap between 12- and 14-kpt exports via STUDENT_ONNX without code changes.
    conf overrides the detection gate: a hand in a grip crop is a far smaller
    target than a person and needs a lower bar than CONF.
    """
    o = out[0]
    if nk is None:
        nk = (o.shape[0] - 5) // 3
    gate = CONF if conf is None else conf
    confs = o[4]
    best = int(confs.argmax())
    if confs[best] < gate:
        return None
    kp = np.empty((nk, 3), np.float32)
    for k in range(nk):
        kp[k, 0] = (o[5 + 3 * k, best] - dx) / scale
        kp[k, 1] = (o[6 + 3 * k, best] - dy) / scale
        kp[k, 2] = o[7 + 3 * k, best]
    return kp


class PivotLock:
    """Which wrist the cane rotates about, held steady across frames.

    The pivot is the wrist nearest the grip, but deciding that every frame makes
    it flip whenever the two wrists are near-equidistant (both hands in front of
    the body, or a jittering grip keypoint). The two wrists are a shoulder-width
    apart, so a flip swings the measured cane angle between two baselines and
    the width/speed rules read that as motion. The choice is therefore held and
    only revisited once a second, and only changes when the other wrist is
    clearly closer.
    """
    RELOCK_S = 1.0
    MARGIN = 0.6          # the other wrist must be this much closer to take over

    def __init__(self):
        self.idx = None
        self.t_last = -1e9

    def pick(self, kp, t):
        grip = kp[6, :2]
        dist = {i: float(np.linalg.norm(kp[i, :2] - grip))
                for i in (4, 5) if kp[i, 2] >= VIS}
        if not dist:
            self.idx = None
            return grip                       # no wrist visible: grip is the fallback
        if self.idx not in dist:
            self.idx, self.t_last = min(dist, key=dist.get), t
        elif t - self.t_last >= self.RELOCK_S:
            self.t_last = t
            other = next((i for i in dist if i != self.idx), None)
            if other is not None and dist[other] < dist[self.idx] * self.MARGIN:
                self.idx = other
        return kp[self.idx, :2]


def _geometry(kp, pivot=None):
    """12-kpt array -> (body_angle, grip_off) or (nan, nan).

    Torso axis falls back to the hip-line perpendicular when shoulders are out
    of frame (the client films close — shoulders are often cut off). grip_off is
    the grip's lateral offset from the hip midline, normalized by the shoulder
    EDGE width (kpts 10/11), hip width as fallback.
    """
    ok = lambda i: kp[i, 2] >= VIS
    if not (ok(2) and ok(3) and ok(6) and ok(7)):
        return np.nan, np.nan
    hip_mid = (kp[2, :2] + kp[3, :2]) / 2
    grip, tip = kp[6, :2], kp[7, :2]
    if ok(0) and ok(1):
        down = hip_mid - (kp[0, :2] + kp[1, :2]) / 2
    else:
        hl = kp[3, :2] - kp[2, :2]
        down = np.array([-hl[1], hl[0]])
        if down[1] < 0:
            down = -down
    n = np.linalg.norm(down)
    if n < 1e-3:
        return np.nan, np.nan
    down /= n
    right = np.array([-down[1], down[0]])
    if right[0] < 0:
        right = -right
    if pivot is not None:
        piv = pivot                           # held by a PivotLock across frames
    else:
        wr = [kp[i, :2] for i in (4, 5) if ok(i)]
        piv = min(wr, key=lambda w: np.linalg.norm(w - grip)) if wr else grip
    cv_ = tip - piv
    nc = np.linalg.norm(cv_)
    if nc < 1e-3:
        return np.nan, np.nan
    cv_ /= nc
    angle = float(np.degrees(np.arctan2(down[0] * cv_[1] - down[1] * cv_[0], down @ cv_)))
    if ok(10) and ok(11):
        norm = float(np.linalg.norm(kp[11, :2] - kp[10, :2]))
    else:
        norm = float(np.linalg.norm(kp[3, :2] - kp[2, :2])) * 1.3
    grip_off = float(np.dot(grip - hip_mid, right) / max(norm, 1e-3))
    return angle, grip_off


ANK_VIS = 0.5   # ankles gate harder: the model reports honest low conf when feet leave frame


def _step_signals(kp):
    """Gait signals for the out-of-step rule (needs the 14-kpt student), or None.

    step : (L_ankle_y - R_ankle_y) / torso length — oscillates as steps alternate;
           extrema mark step events, sign says which foot is planted forward
    latL/latR : lateral offset of each ankle from the hip midline (image-right
           positive), normalized like grip_off
    tip  : the cane tip's lateral offset on the same axis. Out of step per the
           client's definition = tip on the SAME side as the stepping foot.
    """
    if kp is None or len(kp) < 14:
        return None
    ok = lambda i, v=VIS: kp[i, 2] >= v
    if not (ok(2) and ok(3) and ok(7) and ok(12, ANK_VIS) and ok(13, ANK_VIS)):
        return None
    hip_mid = (kp[2, :2] + kp[3, :2]) / 2
    # The step signal is normalised by HIP WIDTH, not torso length: torso used
    # to switch between a real shoulder-hip measure and a hip-width fallback
    # depending on whether shoulders were detected, so the same stride scored
    # differently between filming setups (second setup: every stride fell
    # under the amplitude gate and gait coaching went silent). Hip width is
    # always available on the same frames the ankles are.
    hipw = float(np.linalg.norm(kp[3, :2] - kp[2, :2]))
    if hipw < 1e-3:
        return None
    if ok(10) and ok(11):
        norm = float(np.linalg.norm(kp[11, :2] - kp[10, :2]))
    else:
        norm = float(np.linalg.norm(kp[3, :2] - kp[2, :2])) * 1.3
    norm = max(norm, 1e-3)
    step = float((kp[12, 1] - kp[13, 1]) / hipw)
    lat_l = float((kp[12, 0] - hip_mid[0]) / norm)
    lat_r = float((kp[13, 0] - hip_mid[0]) / norm)
    tip = float((kp[7, 0] - hip_mid[0]) / norm)
    return step, lat_l, lat_r, tip


_hand21_sess = None


def _get_hand21():
    global _hand21_sess
    if _hand21_sess is None:
        _hand21_sess = ort.InferenceSession(HAND21, providers=["CPUExecutionProvider"])
    return _hand21_sess


def _knuckle_angle(frame, kp):
    """Adaptive grip window -> hand21 -> knuckle-line angle (deg) or None."""
    if kp[6, 2] < VIS:
        return None
    H, W = frame.shape[:2]
    grip = kp[6, :2]
    edgew = np.linalg.norm(kp[11, :2] - kp[10, :2]) if kp[10, 2] >= VIS and kp[11, 2] >= VIS else 300.0
    side = int(np.clip(1.5 * edgew, 180, min(W, H)))
    x0, y0 = max(int(grip[0] - side / 2), 0), max(int(grip[1] - side / 2), 0)
    crop = frame[y0:min(y0 + side, H), x0:min(x0 + side, W)]
    if crop.size == 0:
        return None
    h, w = crop.shape[:2]
    scale = min(HSIZE / w, HSIZE / h)
    nw, nh = round(w * scale), round(h * scale)
    canvas = np.full((HSIZE, HSIZE, 3), 114, np.uint8)
    canvas[:nh, :nw] = cv2.resize(crop, (nw, nh))
    blob = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    sess = _get_hand21()
    out = sess.run(None, {sess.get_inputs()[0].name: blob.transpose(2, 0, 1)[None]})[0]
    hk = _decode(out, scale, 0, 0, nk=21)
    if hk is None:
        return None
    v = hk[17, :2] - hk[5, :2]
    return float(np.degrees(np.arctan2(v[1], v[0])))


def _scan_knuckles(video_path):
    """(t, knuckle_angle) samples for the rolling check, scanned at half frame rate.

    Kept separate from _sweep_events so the roll scan can be pointed at another
    file when the caller has one — the upload path analyses the original before
    normalising, so it does not need this, but an already-normalised archive
    would.

    Resolution matters here more than anywhere else in the pipeline: on a
    far-view shot the grip crop at 480p holds a quarter of the pixels it has in
    the original, and hand21 recovers a knuckle angle on 8% of frames instead
    of 40%. The roll post-pass needs eight samples inside a three-second
    window, so at that density no window qualifies and rolling goes undetected
    rather than reported.
    """
    sess = _get_student()
    in_name = sess.get_inputs()[0].name
    cap = cv2.VideoCapture(video_path)
    knuckles = []
    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        fi = -1
        while True:
            ok, f = cap.read()
            if not ok:
                break
            fi += 1
            if fi % 2:
                continue
            blob, scale, dx, dy = _letterbox(f)
            kp = _decode(sess.run(None, {in_name: blob})[0], scale, dx, dy)
            if kp is None:
                continue
            ka = _knuckle_angle(f, kp)
            if ka is not None:
                knuckles.append((fi / fps, ka))
    finally:
        cap.release()
    return knuckles


def _sweep_events(video_path, roll_path=None):
    """Comprehensive far-view analysis: sweep guidance + wrist-rolling post-pass.

    roll_path: scan the rolling check on this file instead (the pre-normalised
    original, where the hand is still big enough to read).
    """
    sess = _get_student()
    in_name = sess.get_inputs()[0].name
    guide = FarGuidance()
    pivot = PivotLock()
    cap = cv2.VideoCapture(video_path)
    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        events, fi = [], -1
        knuckles = []                        # (t, knuckle_deg) for the rolling check
        while True:
            ok, f = cap.read()
            if not ok:
                break
            fi += 1
            t = fi / fps
            blob, scale, dx, dy = _letterbox(f)
            kp = _decode(sess.run(None, {in_name: blob})[0], scale, dx, dy)
            body_angle = grip_off = np.nan
            gait = None
            if kp is not None:
                body_angle, grip_off = _geometry(kp, pivot.pick(kp, t))
                gait = _step_signals(kp)
                if roll_path is None and not np.isnan(body_angle) and fi % 2 == 0:
                    ka = _knuckle_angle(f, kp)          # roll scan at half rate
                    if ka is not None:
                        knuckles.append((t, ka))
            for e in guide.update(t, body_angle=body_angle, grip_off=grip_off, gait=gait):
                events.append(FeedbackEvent(e["kind"], e["cue"], e["value"], e["confidence"], int(e["t"] * 1000)))
    finally:
        cap.release()

    if roll_path is not None:
        knuckles = _scan_knuckles(roll_path)

    # rolling post-pass: SUSTAINED high knuckle-line oscillation -> "do not
    # roll" + suppress misleading cues. Two guards against tracker noise
    # (client-clip audit: real rolling holds ~60-120deg for its whole duration,
    # glitches are single windows or absurd 175deg spikes):
    #   - windows with std > ROLL_STD_NOISE are landmark glitches, not motion
    #   - a lone hot window never fires; it takes ROLL_MIN_WIN consecutive ones
    hot = []
    t0 = 0.0
    t_end = knuckles[-1][0] if knuckles else 0.0
    while t0 + ROLL_WIN <= t_end:
        w = [a for (tt, a) in knuckles if t0 <= tt < t0 + ROLL_WIN]
        if len(w) >= 8 and ROLL_STD < float(np.std(w)) <= ROLL_STD_NOISE:
            hot.append(t0)
        t0 += 1.0
    roll_windows = []
    run = []
    for h in hot + [None]:
        if run and h is not None and h - run[-1] <= 1.0 + 1e-6:
            run.append(h)
            continue
        if len(run) >= ROLL_MIN_WIN:
            roll_windows.append((run[0], run[-1] + ROLL_WIN))
        run = [] if h is None else [h]
    if roll_windows:
        def in_roll(ms):
            return any(a <= ms / 1000 <= b for a, b in roll_windows)
        events = [e for e in events
                  if not (e.kind in ("width", "hand", "drift", "step") and in_roll(e.t_ms))]
        for a, b in roll_windows:
            events.append(FeedbackEvent("roll", "do not roll your wrist", round(b - a, 1), 0.9, int(a * 1000)))
    return events


def _grip_point(frame):
    """Cane grip (x, y) in frame pixels via the cane detector, or None."""
    sess = _get_cane()
    blob, scale, dx, dy = _letterbox(frame, 640)   # cane_grip.onnx is a fixed 640 export
    kp = _decode(sess.run(None, {sess.get_inputs()[0].name: blob})[0], scale, dx, dy, nk=2)
    if kp is not None and kp[0, 2] >= 0.5:   # false grips poison the identity gate
        return kp[0, :2]
    return None


class HandTarget:
    """Locks hand analysis onto the cane-holding hand.

    MediaPipe with num_hands=2 reports every hand it sees; without this the
    VIDEO tracker happily follows the free hand for a whole clip. The cane
    detector refreshes the grip position every `every` frames and the hand
    whose palm sits closest to it wins; between refreshes selection sticks to
    the previously chosen hand."""

    PALM = [0, 5, 9, 13, 17]

    def __init__(self, every: int = 10):
        self.every = every
        self.grip = None
        self.last = None
        self.i = 0
        self.grip_age = 0    # frames since last confirmation

    def pick(self, frame, hands_px):
        if self.i % self.every == 0 or self.grip is None:
            g = _grip_point(frame)
            if g is not None:
                self.grip = g
                self.grip_age = 0
        self.i += 1
        self.grip_age += 1
        if self.grip is not None and self.grip_age > 3 * self.every:
            self.grip = None      # stale/false grip must not veto real hands forever
        if not hands_px:
            return None
        def centre(pts):
            return pts[self.PALM].mean(axis=0)
        def span(pts):
            return float(np.linalg.norm(pts[5] - pts[17]) + 1e-6)
        if self.grip is not None:
            idx = min(range(len(hands_px)), key=lambda k: float(np.hypot(*(centre(hands_px[k]) - self.grip))))
            # identity gate: nearest hand still far from the grip means the cane
            # hand is not visible this frame - report nothing rather than the
            # free hand.
            if float(np.hypot(*(centre(hands_px[idx]) - self.grip))) > 3.0 * span(hands_px[idx]):
                return None
        elif self.last is not None:
            idx = min(range(len(hands_px)), key=lambda k: float(np.hypot(*(centre(hands_px[k]) - self.last))))
        else:
            idx = 0
        self.last = centre(hands_px[idx])
        return idx


_rtm_hand = None


def _get_rtm_hand():
    global _rtm_hand
    if _rtm_hand is None:
        from rtmlib import RTMDet, RTMPose
        _rtm_hand = (
            RTMDet(RTMDET_HAND, model_input_size=(320, 320), backend="onnxruntime", device="cpu"),
            RTMPose(RTMPOSE_HAND, model_input_size=(256, 256), backend="onnxruntime", device="cpu"),
        )
    return _rtm_hand


def _hand_events(video_path):
    """Offline hand analysis: cane grip anchor -> RTMDet hand boxes -> pick the
    cane hand -> 1.3x margin crop -> RTMPose-Hand 21 kpts -> NearGuidance.

    Pretrained RTMDet/RTMPose replace MediaPipe here (99% vs 95% cane-hand
    coverage on client-style close-ups); live keeps MediaPipe for latency."""
    det, rtm = _get_rtm_hand()
    guide = NearGuidance()
    cap = cv2.VideoCapture(video_path)
    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        W = int(cap.get(3)); H = int(cap.get(4))
        events, fi = [], -1
        grip = None; last = None
        while True:
            ok, f = cap.read()
            if not ok:
                break
            fi += 1
            t = fi / fps
            if fi % 10 == 0:
                g = _grip_point(f)
                if g is not None:
                    grip = g
            boxes = det(f)
            if len(boxes):
                if grip is not None:
                    cts = [((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) for b in boxes]
                    dists = [float(np.hypot(c[0] - grip[0], c[1] - grip[1])) for c in cts]
                    i = int(np.argmin(dists))
                    side_i = max(boxes[i][2] - boxes[i][0], boxes[i][3] - boxes[i][1])
                    # identity gate: if even the nearest hand sits far from the cane
                    # grip, it is the FREE hand (cane hand missed this frame) - keep
                    # the previous lock instead of jumping across.
                    if dists[i] <= 1.5 * side_i:
                        last = boxes[i]
                elif last is None:
                    last = boxes[0]
            roll2d = np.nan
            if last is not None:
                b = last
                cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                side = max(b[2] - b[0], b[3] - b[1]) * 1.3
                x0, y0 = max(int(cx - side / 2), 0), max(int(cy - side / 2), 0)
                x1, y1 = min(int(cx + side / 2), W), min(int(cy + side / 2), H)
                if x1 > x0 and y1 > y0:
                    kpts, scores = rtm(f[y0:y1, x0:x1], bboxes=[[0, 0, x1 - x0, y1 - y0]])
                    if len(kpts) and (scores[0] > 0.3).sum() >= 8:
                        s_, kp = scores[0], kpts[0]
                        if s_[5] > 0.3 and s_[17] > 0.3:
                            v = kp[17] - kp[5]
                            roll2d = float(np.degrees(np.arctan2(v[1], v[0])))
            for e in guide.update(t, roll2d=roll2d, palm3d=np.nan):
                events.append(FeedbackEvent(e["kind"], e["cue"], e["value"], e["confidence"], int(e["t"] * 1000)))
    finally:
        cap.release()
    return events


def _hand_events_mediapipe(video_path):
    import mediapipe as mp
    hand = new_hand_landmarker()   # fresh: VIDEO mode is stateful and needs monotonic timestamps
    guide = NearGuidance()
    target = HandTarget()
    cap = cv2.VideoCapture(video_path)
    try:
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
            H, W = f.shape[:2]
            hands_px = [np.array([[p.x * W, p.y * H] for p in h], np.float32) for h in res.hand_landmarks or []]
            sel = target.pick(f, hands_px)
            if sel is not None:
                pts = hands_px[sel]
                # reject wrist-dragged-onto-cane mis-fits
                if np.linalg.norm(pts[0] - pts[9]) / (np.linalg.norm(pts[5] - pts[17]) + 1e-6) <= 4.0:   # cane-GRIPPING hands foreshorten the knuckle span; real grips measure up to ~4.1
                    v = pts[17] - pts[5]
                    roll2d = float(np.degrees(np.arctan2(v[1], v[0])))
                    if res.hand_world_landmarks and len(res.hand_world_landmarks) > sel:
                        wl = np.array([[p.x, p.y, p.z] for p in res.hand_world_landmarks[sel]], np.float32)
                        n = np.cross(wl[5] - wl[0], wl[17] - wl[0]); n /= np.linalg.norm(n) + 1e-6
                        palm3d = float(np.degrees(np.arctan2(n[0], n[2])))
            for e in guide.update(t, roll2d=roll2d, palm3d=palm3d):
                events.append(FeedbackEvent(e["kind"], e["cue"], e["value"], e["confidence"], int(e["t"] * 1000)))
    finally:
        cap.release()
        hand.close()
    return events


# ---- live streaming (per-frame, stateful guidance per connection) ----

def new_hand_landmarker():
    """Fresh VIDEO-mode landmarker for one live connection (tracking is stateful)."""
    import mediapipe as mp
    from mediapipe.tasks import python as mpp
    from mediapipe.tasks.python import vision
    return vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_path=HAND_TASK),
        running_mode=vision.RunningMode.VIDEO, num_hands=2,
        min_hand_detection_confidence=0.4, min_tracking_confidence=0.3))


def sweep_live_frame(frame, t: float, guide) -> dict:
    """One sweep frame -> normalized 12 kpts + body angle + events."""
    sess = _get_student()
    in_name = sess.get_inputs()[0].name
    H, W = frame.shape[:2]
    blob, scale, dx, dy = _letterbox(frame)
    kp = _decode(sess.run(None, {in_name: blob})[0], scale, dx, dy)
    body_angle = grip_off = np.nan
    if kp is not None:
        # the lock must survive between frames; the guide is the session-scoped
        # object the caller already keeps, so it carries the pivot state too
        lock = getattr(guide, "_pivot_lock", None)
        if lock is None:
            lock = PivotLock()
            guide._pivot_lock = lock
        body_angle, grip_off = _geometry(kp, lock.pick(kp, t))
    events = guide.update(t, body_angle=body_angle, grip_off=grip_off,
                          gait=_step_signals(kp))
    out_kp = None
    if kp is not None:
        out_kp = [[round(float(x) / W, 4), round(float(y) / H, 4), round(float(c), 2)]
                  for x, y, c in kp]
    return {"task": "sweep", "t": round(t, 2), "kpts": out_kp,
            "angle": None if np.isnan(body_angle) else round(body_angle, 1),
            "events": events}


HAND_LIVE_VIS = 0.3     # mean hand21 keypoint confidence below this = no hand
# hand21's own detector gate, separate from the pose student's CONF. A hand in a
# far-view grip crop is a much smaller, blurrier target than a whole person, and
# 0.25 was rejecting frames that hold a perfectly usable hand: on the test
# rolling clip it decoded 41% of frames against 49% at 0.10, and the roll signal
# was IDENTICAL either way (std 96 both) — the extra frames are real hands, not
# noise. Going further to 0.05 reaches 60% but the signal starts to degrade
# (rolling 96 -> 95 while correct technique rises 53 -> 57), so 0.10 is the end
# of the free lunch.
HAND21_CONF = 0.10


def hand21_live_frame(frame, t: float, hand, guide, target=None) -> dict:
    """Live hand roll from hand21 on a pose-located grip crop (the default).

    hand21 is a CROP-level model. An earlier attempt ran it on the whole
    letterboxed frame and detected nothing on a webcam; the offline rolling
    analysis has always cropped to the grip first, so this variant does the
    same — the student pose locates the grip, the crop goes to hand21, and the
    landmarks are mapped back to frame coordinates for the overlay.

    `hand`/`target` are accepted so the controller can swap implementations
    without changing its call; neither is used (hand21 is a stateless
    singleton).
    """
    H, W = frame.shape[:2]
    sess = _get_student()
    blob, scale, dx, dy = _letterbox(frame)
    kp = _decode(sess.run(None, {sess.get_inputs()[0].name: blob})[0], scale, dx, dy)
    roll2d = np.nan
    lm = None
    if kp is not None and kp[6, 2] >= VIS:
        grip = kp[6, :2]
        edgew = (np.linalg.norm(kp[11, :2] - kp[10, :2])
                 if kp[10, 2] >= VIS and kp[11, 2] >= VIS else 300.0)
        side = int(np.clip(1.5 * edgew, 180, min(W, H)))
        x0 = max(int(grip[0] - side / 2), 0)
        y0 = max(int(grip[1] - side / 2), 0)
        crop = frame[y0:min(y0 + side, H), x0:min(x0 + side, W)]
        if crop.size:
            h, w = crop.shape[:2]
            cs = min(HSIZE / w, HSIZE / h)
            nw, nh = round(w * cs), round(h * cs)
            canvas = np.full((HSIZE, HSIZE, 3), 114, np.uint8)
            canvas[:nh, :nw] = cv2.resize(crop, (nw, nh))
            cblob = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
            hs = _get_hand21()
            out = hs.run(None, {hs.get_inputs()[0].name: cblob.transpose(2, 0, 1)[None]})[0]
            hk = _decode(out, cs, 0, 0, nk=21, conf=HAND21_CONF)
            if hk is not None and float(np.mean(hk[:, 2])) >= HAND_LIVE_VIS:
                # crop coords -> frame coords -> normalised, so the overlay and
                # the roll gauge keep the shape the frontend already draws
                lm = [[round(float(x + x0) / W, 4), round(float(y + y0) / H, 4)]
                      for x, y, _ in hk]
                v = hk[17, :2] - hk[5, :2]
                roll2d = float(np.degrees(np.arctan2(v[1], v[0])))
    events = guide.update(t, roll2d=roll2d)
    return {"task": "hand", "t": round(t, 2), "lm": lm,
            "roll": None if np.isnan(roll2d) else round(roll2d, 1),
            "events": events}


def hand_live_frame(frame, t: float, hand, guide, target=None) -> dict:
    """One hand frame -> normalized 21 landmarks + roll signals + events.

    `target` (HandTarget) locks onto the cane-holding hand; without it the
    first detected hand wins (old behaviour)."""
    import mediapipe as mp
    im = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
    res = hand.detect_for_video(im, int(t * 1000))
    roll2d = palm3d = np.nan
    lm = None
    H, W = frame.shape[:2]
    hands_px = [np.array([[p.x * W, p.y * H] for p in h], np.float32) for h in res.hand_landmarks or []]
    sel = target.pick(frame, hands_px) if target is not None else (0 if hands_px else None)
    if sel is not None:
        h = res.hand_landmarks[sel]
        pts = hands_px[sel]
        if np.linalg.norm(pts[0] - pts[9]) / (np.linalg.norm(pts[5] - pts[17]) + 1e-6) <= 4.0:   # cane-GRIPPING hands foreshorten the knuckle span; real grips measure up to ~4.1
            lm = [[round(p.x, 4), round(p.y, 4)] for p in h]
            v = pts[17] - pts[5]
            roll2d = float(np.degrees(np.arctan2(v[1], v[0])))
            if res.hand_world_landmarks and len(res.hand_world_landmarks) > sel:
                wl = np.array([[p.x, p.y, p.z] for p in res.hand_world_landmarks[sel]], np.float32)
                n = np.cross(wl[5] - wl[0], wl[17] - wl[0]); n /= np.linalg.norm(n) + 1e-6
                palm3d = float(np.degrees(np.arctan2(n[0], n[2])))
    events = guide.update(t, roll2d=roll2d, palm3d=palm3d)
    return {"task": "hand", "t": round(t, 2), "lm": lm,
            "roll": None if np.isnan(roll2d) else round(roll2d, 1),
            "events": events}


def analyse_video(video_path: str, task_type: str, roll_path: str = None) -> list[dict]:
    """Analyse a full practice clip; return feedback events (dicts) ordered by time.

    roll_path: optional pre-normalisation copy of the same clip. The rolling
    check reads the hand, which does not survive the downscale to 480p, so it
    is scanned there while everything else uses the normalised file.
    """
    if task_type == "sweep":
        events = _sweep_events(video_path, roll_path=roll_path)
    elif task_type == "hand":
        events = _hand_events(video_path)
    else:
        raise ValueError("task_type must be 'hand' or 'sweep'")
    events.sort(key=lambda e: e.t_ms)
    return [asdict(e) for e in events]
