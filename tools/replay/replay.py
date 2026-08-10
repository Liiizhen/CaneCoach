"""Replay the far-view rules over cached keypoints — no model, no video decode.

    import replay
    replay.clips()                     -> list of cache keys
    t, kp, meta = replay.load(key)     -> (N,) times, (N,14,3) keypoints, meta
    replay.cues(key)                   -> events exactly as analyse_video would give
    replay.cues(key, cfg={...})        -> same, with CONFIG overrides applied

Everything is recomputed from the cached keypoints in caches/, so rule
experiments are instant and reproducible: a threshold change can be checked
against the whole labelled set in seconds (see README.md alongside this file).
Rebuild or extend the cache only when the model changes or new graded footage
arrives:
    python build_cache.py <videos_root>
"""
import json, os, sys, copy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHES = os.path.join(HERE, "caches")
BACKEND = os.path.normpath(os.path.join(HERE, "..", "..", "backend"))
if BACKEND not in sys.path:
    sys.path.insert(0, BACKEND)
os.environ.setdefault("STUDENT_ONNX", os.path.join(BACKEND, "app/cv/models/student14_320.onnx"))
os.environ.setdefault("STUDENT_SIZE", "320")

from app.cv.pipeline import (_geometry, _step_signals, PivotLock,        # noqa: E402
                             ROLL_WIN, ROLL_STD, ROLL_STD_NOISE, ROLL_MIN_WIN)
from app.cv import guidance as G                                          # noqa: E402

INDEX = json.load(open(os.path.join(CACHES, "index.json")))


def clips(label=None):
    return [k for k, v in INDEX.items() if label is None or v["label"] == label]


def load(key):
    meta = INDEX[key]
    d = np.load(os.path.join(CACHES, meta["file"]))
    kp = d["kp"]
    t = np.arange(len(kp)) / float(meta["fps"])
    return t, kp, meta


def signals(key):
    """Per-frame (t, body_angle, grip_off, gait) with the pivot held as in production."""
    t, kp, _ = load(key)
    lock = PivotLock()
    out = []
    for i, k in enumerate(kp):
        if np.isnan(k[0, 0]):
            out.append((t[i], np.nan, np.nan, None)); continue
        ba, go = _geometry(k, lock.pick(k, t[i]))
        out.append((t[i], ba, go, _step_signals(k)))
    return out


def _roll_windows(key):
    """The rolling post-pass from analyse_video, replayed from cached knuckle angles."""
    meta = INDEX[key]
    d = np.load(os.path.join(CACHES, meta["file"]))
    ka = d["knuckle"] if "knuckle" in d else np.array([])
    fps = float(meta["fps"])
    knuckles = [(i / fps, float(v)) for i, v in enumerate(ka) if not np.isnan(v)]
    hot, t0 = [], 0.0
    t_end = knuckles[-1][0] if knuckles else 0.0
    while t0 + ROLL_WIN <= t_end:
        w = [a for (tt, a) in knuckles if t0 <= tt < t0 + ROLL_WIN]
        if len(w) >= 8 and ROLL_STD < float(np.std(w)) <= ROLL_STD_NOISE:
            hot.append(t0)
        t0 += 1.0
    windows, run = [], []
    for h in hot + [None]:
        if run and h is not None and h - run[-1] <= 1.0 + 1e-6:
            run.append(h); continue
        if len(run) >= ROLL_MIN_WIN:
            windows.append((run[0], run[-1] + ROLL_WIN))
        run = [] if h is None else [h]
    return windows


def cues(key, cfg=None, with_roll=True):
    """Events for this clip, matching analyse_video. cfg overrides CONFIG entries."""
    conf = copy.deepcopy(G.CONFIG)
    if cfg:
        conf.update(cfg)
    guide = G.FarGuidance(conf)
    events = []
    for (t, ba, go, gait) in signals(key):
        events += guide.update(t, body_angle=ba, grip_off=go, gait=gait)
    if not with_roll:
        return events
    windows = _roll_windows(key)
    if windows:
        inside = lambda t: any(a <= t <= b for a, b in windows)
        events = [e for e in events
                  if not (e["kind"] in ("width", "hand", "drift", "step") and inside(e["t"]))]
        for a, b in windows:
            events.append({"t": round(a, 2), "kind": "roll",
                           "cue": "do not roll your wrist",
                           "value": round(b - a, 1), "confidence": 0.9})
        events.sort(key=lambda e: e["t"])
    return events


def summary(cfg=None, label=None):
    rows = []
    for k in clips(label):
        ev = cues(k, cfg)
        kinds = {}
        for e in ev:
            kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
        rows.append((k, len(ev), kinds))
    return rows


if __name__ == "__main__":
    for k, n, kinds in summary():
        print(f"{k[:52]:54s} {n:3d}  {kinds}")
