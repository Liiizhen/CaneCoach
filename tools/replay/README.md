# Offline rule replay — retuning without re-running the model

Every coaching threshold was calibrated by replaying the rules over cached
keypoints, and this folder makes that loop available to whoever tunes the
system next. The model ran once over the labelled set (23 clips: 14 graded by
the client, 9 filmed by the team); the raw per-frame keypoints live in
`caches/`, so a threshold change can be checked against every clip in seconds
— no GPU, no video decode, and results identical to what `analyse_video`
would produce on the original footage.

## Requirements

Runs on the host (not in Docker), against the backend source two levels up:

```bash
pip install numpy opencv-python-headless onnxruntime
```

## Check the current thresholds against every labelled clip

```bash
cd tools/replay
python replay.py
```

One line per clip: cue count and cue kinds. The expected shape of the output
is the calibration result documented in `docs/TUNING.md` — good-technique
clips silent (one known exception, see TUNING §5 and the README limitations),
each fault clip firing its labelled fault.

## Try a threshold change before committing to it

```python
import replay

# what would a stricter width band do to the whole labelled set?
for key, n, kinds in replay.summary(cfg={"ANG_LO": 30.0}):
    print(key, n, kinds)

# or inspect one clip's events in detail
replay.cues("poor/Cane arc too narrow on both sides", cfg={"ANG_LO": 30.0})
```

`cfg` takes any key from `backend/app/cv/params.json` / `guidance.py` CONFIG.
Once a change looks right here, put it in `params.json` and restart the
backend (`docs/TUNING.md` has the full procedure and per-parameter guidance).

## Add newly graded footage

```bash
python build_cache.py /path/to/videos
```

A folder with the client's `Good technique` / `Poor technique` subfolders is
cached under those labels; a flat folder of clips is cached as `extra`. New
entries merge into `caches/index.json`, so the labelled set grows
incrementally. Re-run it over existing footage only when the pose model
itself changes — the cache holds model output, not rule output.

The recommended retune loop, end to end: an O&M specialist grades new
recordings → `build_cache.py` caches them → sweep candidate thresholds with
`replay.summary(cfg=...)` until the cues match the grading → copy the values
into `params.json`.
