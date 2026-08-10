# Tuning the coaching thresholds

Every number the coaching rules test against lives in
[`backend/app/cv/params.json`](../backend/app/cv/params.json). Edit that file
and restart the backend — no code change, no rebuild of the models.

```bash
# retune in place
vi backend/app/cv/params.json
docker compose restart backend

# or keep a per-site file outside the source tree
CANECOACH_PARAMS=/etc/canecoach/params.json docker compose up
```

Any key you omit falls back to the built-in default in
`backend/app/cv/guidance.py`, which also carries the reasoning behind each
number in comments. Unknown keys and keys beginning with `_` are ignored, so
the file can hold notes. A missing or malformed file leaves the defaults in
place rather than stopping the system.

**Before changing anything, read §5.** Most of these numbers were calibrated
against a small labelled set, and some of them are separating classes that
barely separate.

---

## 1. Sweep width

The arc's angular swing per half-sweep, measured on the cane itself, so it does
not change with the trainee's distance from the camera.

| Key | Default | Meaning |
|---|---|---|
| `ANG_LO` | 27.0 | Swing below this (deg) → "sweep a little wider" |
| `ANG_HI` | 60.0 | Swing above this → "narrower arc" |
| `ANG_DB` | 8.0 | Deadband for detecting a turning point; raise if jitter creates phantom sweeps |
| `BAND_MARGIN` | 0.05 | A cue must clear its band by this fraction. Stops coin-flip coaching on values sitting exactly on a threshold |

Calibration: the client's labelled clips measure 32–52° when correct, 19–23°
when labelled too narrow, 68–83° when labelled too wide.

**Raise `ANG_LO`** to coach a wider arc more aggressively; **lower `ANG_HI`**
to be stricter about over-sweeping.

## 2. Arc centring and hand position

| Key | Default | Meaning |
|---|---|---|
| `DRIFT_DEG` | 12.0 | Mean turning-point angle beyond this (deg) → "arc off-centre" |
| `HAND_MED` | 0.43 | Rolling-median grip offset from the body midline (in shoulder-widths) above which the hand is cued |
| `HAND_MED_WIN` | 4.0 | Window (s) for that median. Hand position is a posture, so it is judged over seconds, not frames |
| `HAND_OFF` | 0.45 | Instantaneous offset threshold, retained for reference |

Calibration: correct technique measures ±8° of drift, the asymmetric-arc clips
±17–21°. Grip offset is ~0.01 when correct and 0.46 on the labelled fault; a
correct clip filmed with a wide reach touches 0.41, which is why the median
window exists.

## 3. Cane–gait coordination (out of step)

The client's definition: the cane tip should be on the side of the **rear**
foot, opposite the foot stepping forward.

| Key | Default | Meaning |
|---|---|---|
| `STEP_DB` | 0.20 | Deadband on the step signal (ankle Δy in hip-widths) |
| `STEP_AMP` | 0.40 | A half-cycle smaller than this is keypoint jitter, not a stride |
| `STEP_TMIN` | 0.2 | A half-cycle shorter than this (s) is not a stride |
| `STEP_MERGE` | 0.35 | Two step events closer than this (s) are one physical step |
| `STEP_SIG` | 0.10 | Mid-swing the tip has no meaningful side; skip events below this |
| `STEP_BAD` | 4 | Consecutive same-side strides required by the fallback counter |

The verdict comes from a **phase test**, not from counting events: the cane
tip's lateral offset is correlated against the step signal over one walking
cycle. In step, the two oppose each other; out of step, they move together.

| Key | Default | Meaning |
|---|---|---|
| `STEP_PHASE` | true | Use the phase test (false = event counting only) |
| `STEP_R` | 0.45 | Correlation above this → out of step |
| `STEP_PH_CYCLES` | 1.0 | Window length in walking cycles |
| `STEP_PH_RUN` | 2 | Consecutive out-of-band windows before cueing |
| `STEP_PH_EVAL` | 0.25 | Re-estimate at most this often (s) |
| `STEP_PH_HOLD` | 2.0 | How long a phase verdict suppresses the fallback counter (s) |
| `STEP_PH_MIN` | 8 | Absolute minimum samples in a correlation window |
| `STEP_PH_COVER` | 0.60 | …and at least this fraction of the frames that should have arrived in it |

Calibration: the two labelled out-of-step clips measure **+0.79**; the highest
of the other twenty is **+0.21**, and most sit between −0.6 and −0.96. `STEP_R`
is placed halfway between those two groups.

Why this replaced counting same-side strides, measured on the same 23 clips:

| | out-of-step clips cued | first cue | false positives |
|---|---|---|---|
| phase test | 2 of 2 | 3.3 s / 2.4 s | **0** |
| counting, 2 consecutive | 2 of 2 | 3.3 s / 2.4 s | 2 |
| counting, 4 consecutive | 2 of 2 | 4.1 s / 3.8 s | 0 |

The event counter judges one stride at a time, so a single mis-read side either
convicts or exonerates. Two clips in the labelled set have side readings that
are a 50% coin flip — for them, two consecutive same-side strides happen by
chance a quarter of the time. The correlation weighs every frame in the window
instead, and on those same clips it reads −0.13 and −0.80: clearly in step.

**Do not shorten `STEP_PH_CYCLES` below 1.0.** Under a full cycle the sign of
the correlation is close to a coin flip: correctly-stepping clips produce
windows as low as −0.92 at half a cycle. The classes only separate once the
window spans a whole cycle.

The event counter is kept as a fallback for windows where the phase test cannot
speak — a gait that is not periodic enough to establish a cycle, for instance.
It requires **four** consecutive same-side strides, not two: simulating a live
stream at 8 fps with 40–55% frame loss, every false out-of-step cue came from
this counter at two or three, and none at four, while genuine faults still cue
13, 12 and 8 times at 0%, 25% and 40% loss. Speed of response comes from the
phase test, so the fallback can afford to be conservative.

### Live streaming and dropped frames

Both `STEP_PH_COVER` and `SPEED_COVER` guard the same failure: a correlation or
an autocorrelation computed over a window that is mostly holes describes which
frames survived, not the trainee. The arrival rate they are measured against is
counted from **every** frame, not from the frames that produced a gait reading —
those thin out together with the losses, so the window would always look full.

Simulated at the live sweep rate (8 fps, ±12% frame jitter), ten runs of thirty
seconds each per condition:

| frame loss | false cues (walking correctly) | fault detected |
|---|---|---|
| 0% | 0 | 10/10 |
| 10% | 0 | — |
| 25% | 0 | 10/10 |
| 40% | 1 | 10/10 |
| 55% | 2 | — |

The rules also hold at 6 fps, so a stuttering stream degrades gracefully rather
than starting to invent faults.

## 4. Sweep tempo

Judged as a **ratio**: the cane's period divided by the walking period, both
measured by autocorrelation over `SPEED_WIN` seconds. A ratio of 1.0 means one
sweep per stride, which is the client's stated ideal.

| Key | Default | Meaning |
|---|---|---|
| `SPEED_FEEDBACK` | true | Master switch for all tempo cueing |
| `SPEED_LO` | 0.90 | Ratio below this → sweeping faster than the walk → "slow down" |
| `SPEED_HI` | 1.10 | Ratio above this → "a bit faster" |
| `SPEED_WIN` | 6.0 | Autocorrelation window (s) |
| `SPEED_EVAL` | 0.5 | Re-estimate at most this often (s) |
| `SPEED_RUN` | 3 | Consecutive out-of-band estimates before a cue |
| `SPEED_REG` | 0.35 | Periodicity required of **both** signals before any verdict |
| `SPEED_COVER` | 0.60 | Fraction of the window's frames that must have produced a gait reading |
| `SPEED_T_MIN` / `SPEED_T_MAX` | 0.7 / 2.5 | Stride periods outside this range are not walking |
| `SPEED_PMIN` / `SPEED_PMAX` | 0.35 / 4.0 | Period search range for the autocorrelation |

Three things worth knowing before touching these:

- **Do not narrow the band to ±5%.** The autocorrelation period is quantised to
  one frame of lag — about ±2.2% at a 1.5 s period and 30 fps — so a ratio of
  two such estimates carries roughly ±4.5% of pure quantisation noise. A ±5%
  band measures the estimator, not the trainee: on the labelled clips it puts
  18% of windows out of band, and 40% on one correctly-paced clip. At ±10% no
  correctly-paced clip in either filming setup produces a single cue.
- **`SPEED_WIN` bounds what can be detected.** An autocorrelation resolves
  periods up to roughly half its window, so 6 s is what it takes to see a
  trainee sweeping at half the walking rate. It also sets the latency: the
  first tempo cue cannot arrive before about 6.4 s of continuous tracking.
- **`SPEED_REG` is the false-alarm control.** Every false tempo cue observed
  during development came from a window where the gait or the sweep was not
  cleanly periodic and the autocorrelation locked onto a harmonic — giving
  ratios of 0.46 and 1.93 on a trainee who was sweeping in time. Correctly
  tracked clips score 0.41–0.69, so 0.35 leaves a small margin. Lowering it
  will bring those false cues back.

`SYNC_SPEED`, `SYNC_LO`, `SYNC_HI`, `T_FAST`, `T_SLOW` belong to the earlier
turning-point tempo estimator. It is off by default and kept only so the two
approaches can be compared.

## 5. Wrist rolling

| Key | Default | Meaning |
|---|---|---|
| `R_BAD` | 45.0 | Roll amplitude (deg) above which rolling is cued |
| `ROLL_DB` | 12.0 | Deadband for roll cycle detection |
| `ROLL_JUMP` | 90.0 | A per-frame jump larger than this is a palm-normal sign flip, not motion |
| `GAP_RESET` | 0.3 | A detection gap longer than this (s) resets the rhythm tracker |
| `RHYTHM_CV` | 0.35 | Retained but **inactive**: the wrist-swing evenness cue was retired because it is not in the client's checklist (their rhythm rule is cane-tap vs step frequency — the tempo band in §4). Roll periods are still tracked for future use |

The offline rolling detector uses a separate threshold in `pipeline.py`
(`ROLL_STD`, 100° of knuckle-angle spread over a 3 s window). True rolling
measures 104–142° across both filming setups; steady sweeping measures 15–93°.

The hand landmarks come from **hand21**, our distilled 21-keypoint model, run on
a crop the pose model places around the grip — the same arrangement offline and
live. Two constants in `pipeline.py` govern it: `HAND21_CONF` (0.10, the
detection gate, deliberately lower than the pose student's `CONF` of 0.25
because a hand in a far-view crop is a far smaller target) and `HAND_LIVE_VIS`
(0.3, the mean landmark confidence below which the frame is treated as no hand).

hand21 was chosen over **MediaPipe Hands**, the off-the-shelf alternative
evaluated during development: MediaPipe expects a hand filling a good part of
the frame, while hand21 reads a hand the pose model has already located — which
is what makes the hand readable at practice distance. Streamed through the live
socket at 1280 px capture, measured per frame:

| footage | MediaPipe | hand21 |
|---|---|---|
| client's rolling clip (314 frames) | 56.4% detected, 3 cues | 100% detected, 11 cues |
| our own rolling clip (196 frames) | 1.0% detected, no cue | 45.4% detected, cues |
| correct technique (both sets) | silent | silent |

Detection also scales hard with capture resolution — 0% at 480 px wide, 29% at
960, 45.4% at 1280 — which is why the live hand view captures at 1280 while the
sweep view stays at 480.

## 6. General

| Key | Default | Meaning |
|---|---|---|
| `COOLDOWN` | 2.0 | Minimum gap (s) between two cues of the same kind |
| `T_MIN` | 0.25 | Half-sweeps shorter than this are detector jitter |

---

## 7. What these numbers are and are not

They are calibrated against **a small labelled set**: 14 clips from the client
and 9 filmed by the team, covering two locations, two cameras and three
subjects. They reproduce every label in that set and stay silent on correct
technique. They have **not** been validated against a wider population, and no
O&M specialist has signed off on the values themselves.

Two specific limits to keep in view when retuning:

- **The narrow/normal boundary is not real yet.** Classifying each side of the
  arc separately, the normal-versus-wide boundary has a comfortable 7–8° of
  separation, but narrow-versus-normal has only 0.5–1.5° — smaller than the
  frame-to-frame noise. Coaching "sweep wider" is therefore reliable only for
  clearly narrow arcs.
- **The tempo band has no positive exemplar.** Every trainee filmed so far
  sweeps once per stride, so `SPEED_LO`/`SPEED_HI` are set where the noise
  floor allows a cue, not where a specialist says a fault begins. A labelled
  too-fast and too-slow recording is the single most useful piece of data
  anyone could add to this project.

The recommended way to retune is to record footage that an O&M specialist has
graded, cache it with `tools/replay/build_cache.py`, and sweep candidate
thresholds with the offline replay in `tools/replay/replay.py` (which
reproduces the live rules exactly from cached keypoints, so checking a change
against the whole labelled set takes seconds), moving the bands until the cues
match the grading. `tools/replay/README.md` walks through the loop; the cached
keypoints for the current labelled set ship in `tools/replay/caches/`.
