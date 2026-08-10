"""Run the deployed model once over graded clips and cache the raw keypoints,
so later rule experiments (replay.py) never touch the model again.

    python build_cache.py <videos_root>

<videos_root> may follow the client's grading convention — "Good technique"
and "Poor technique" subfolders — or be a flat folder of clips, which are
cached under the label "extra". Results merge into caches/index.json, so new
graded footage can be added incrementally without rebuilding what exists.
"""
import os, sys, glob, json
import numpy as np, cv2

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.normpath(os.path.join(HERE, "..", "..", "backend"))
if BACKEND not in sys.path:
    sys.path.insert(0, BACKEND)
os.environ.setdefault("STUDENT_ONNX", os.path.join(BACKEND, "app/cv/models/student14_320.onnx"))
os.environ.setdefault("STUDENT_SIZE", "320")

from app.cv.pipeline import _get_student, _letterbox, _decode, _knuckle_angle, _geometry  # noqa: E402

OUT = os.path.join(HERE, "caches")

VIDEO_EXTS = (".MOV", ".mov", ".mp4", ".MP4", ".webm")


def _clips_under(root):
    """(path, label, key) per clip, following the grading-folder convention."""
    grouped = False
    for grp, label in (("Good technique", "good"), ("Poor technique", "poor")):
        d = os.path.join(root, grp)
        if os.path.isdir(d):
            grouped = True
            for ext in VIDEO_EXTS:
                for p in sorted(glob.glob(os.path.join(d, f"*{ext}"))):
                    name = os.path.splitext(os.path.basename(p))[0]
                    yield p, label, f"{label}/{name}"
    if not grouped:
        for ext in VIDEO_EXTS:
            for p in sorted(glob.glob(os.path.join(root, f"*{ext}"))):
                name = os.path.splitext(os.path.basename(p))[0]
                yield p, "extra", f"extra/{name}"


def main(root):
    os.makedirs(OUT, exist_ok=True)
    index_path = os.path.join(OUT, "index.json")
    index = json.load(open(index_path)) if os.path.exists(index_path) else {}
    sess = _get_student(); inn = sess.get_inputs()[0].name
    for p, label, key in _clips_under(root):
        cap = cv2.VideoCapture(p)
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        frames = []; knuck = []
        fi = -1
        while True:
            ok, f = cap.read()
            if not ok:
                break
            fi += 1
            blob, scale, dx, dy = _letterbox(f)
            kp = _decode(sess.run(None, {inn: blob})[0], scale, dx, dy)
            frames.append(np.full((14, 3), np.nan, np.float32) if kp is None
                          else kp.astype(np.float32))
            # the rolling post-pass samples the knuckle line at half rate on
            # frames where the body geometry is valid; cache it the same way so
            # the offline replay reproduces analyse_video exactly
            ka = np.nan
            if kp is not None and fi % 2 == 0:
                ba, _ = _geometry(kp)
                if not np.isnan(ba):
                    v = _knuckle_angle(f, kp)
                    if v is not None:
                        ka = v
            knuck.append(ka)
        cap.release()
        arr = np.stack(frames) if frames else np.zeros((0, 14, 3), np.float32)
        kn = np.array(knuck, np.float32)
        fn = key.replace("/", "__") + ".npz"
        np.savez_compressed(os.path.join(OUT, fn), kp=arr, knuckle=kn, fps=fps, W=W, H=H)
        det = float(np.mean(~np.isnan(arr[:, 0, 0]))) if len(arr) else 0.0
        index[key] = dict(file=fn, frames=len(arr), fps=round(fps, 3), W=W, H=H,
                          detection_rate=round(det, 3), source=os.path.basename(p), label=label)
        print(f"{key[:46]:48s} {len(arr):5d} frames  det {100*det:5.1f}%", flush=True)
    json.dump(index, open(index_path, "w"), indent=1)
    print("\nindex written to", index_path)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__.strip())
    main(sys.argv[1])
