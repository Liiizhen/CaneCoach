# CaneCoach

A remote cane-guidance and supervision platform for vision-impaired mobility
training. COMP9900 26T2, Project 31 — Team F15C-DONUT.

A trainee practises long-cane technique in front of a standard webcam; the
platform runs real-time computer vision (hand rolling, sweep width, hand
position, sweep tempo, out-of-step gait coordination) and speaks immediate
corrective feedback. Every threshold is editable in
[`backend/app/cv/params.json`](backend/app/cv/params.json) without touching
code — see [`docs/TUNING.md`](docs/TUNING.md). A supervisor can watch live sessions remotely, replay recordings
with every cue on the timeline, and curate the AI's feedback.

**Documentation:** [`docs/INSTALL.md`](docs/INSTALL.md) (installation manual —
prerequisites, build, test walkthrough, troubleshooting) ·
[`docs/TUNING.md`](docs/TUNING.md) (retuning the coaching thresholds) ·
[`docs/USER_GUIDE.md`](docs/USER_GUIDE.md) (plain-language,
for trainees & supervisors) · [`docs/CLIENT_HANDOVER.md`](docs/CLIENT_HANDOVER.md)
(architecture, operations, design decisions) · [`docs/API.md`](docs/API.md)
(API contract)

## Stack

| Layer    | Tech                                                        |
|----------|-------------------------------------------------------------|
| Frontend | React 18 + Vite, react-router (role-split: trainee / supervisor) |
| Backend  | FastAPI, layered (controllers / services / repositories)    |
| Database | PostgreSQL                                                  |
| CV       | Distilled 14-kpt YOLO11n-pose + distilled 21-kpt hand21 (ONNX Runtime, CPU), rule-based guidance |
| Infra    | Docker Compose, GitHub Actions CI                           |

Architecture follows the proposal: backend layers (Fig 7), frontend portals
(Fig 6), data model (Fig 8), CV pipeline (Fig 9).

## Engineering highlights

- **A single distilled pose model** replaces a two-model perception stack:
  person + cane grip/tip + ankles in one 14-keypoint schema, 13 ms per frame
  on CPU, distilled from a 170 ms teacher ensemble
  ([design decisions](docs/CLIENT_HANDOVER.md#3-key-design-decisions-what--why))
- **A second distilled model (hand21)** reads the cane hand from a crop the
  pose model places around the grip — 45.4% frame detection at practice
  distance where the off-the-shelf alternative managed 1.0%
  ([measurements](docs/TUNING.md#5-wrist-rolling))
- **Out-of-step detection is a phase test**, correlating cane tip against
  gait over one walking cycle: 0 false positives on the 23-clip labelled
  set where naive stride counting produced 2
  ([calibration](docs/TUNING.md#3-canegait-coordination-out-of-step))
- **Every threshold is a calibrated, documented, runtime-tunable parameter**
  (`params.json`), each with the measured class separation that justifies it
  ([TUNING.md](docs/TUNING.md))
- **Rules stay robust under stream loss**: simulated at the live 8 fps rate,
  no false cues up to 25% frame loss, faults still caught at 40%
- **174 automated tests in three layers** (unit / component / E2E), run by CI
  on every push, with happy and sad paths throughout (below)
- End-to-end feedback latency **23 ms median** (sweep) / **56 ms** (hand)
  against the client's 200 ms requirement — measured, not estimated

## Run locally

```bash
docker compose up --build
```

- Frontend: http://localhost:8080
- Backend:  http://localhost:5000  (docs at /docs, health at /api/health)

Seed accounts (password `password`): `trainee@example.com`, `supervisor@example.com`.

## Layout

```
backend/app/   controllers/ services/ repositories/ db.py main.py
backend/app/cv/  pose model, geometry, rules layer, ONNX model files
frontend/src/  pages/ components/ stores/ hooks/ lib/ App.tsx
db/init.sql    schema + seed
tools/replay/  offline rule replay over cached keypoints (threshold retuning)
```

See `CONTRIBUTING.md` for the git workflow.

## Tests

Three layers, all run by CI on every push/PR (`.github/workflows/ci.yml`):

**1. Backend unit tests** (126 tests, no database, milliseconds to run):

```
cd backend && pip install pytest httpx2
pytest tests/test_guidance.py tests/test_geometry.py tests/test_services.py tests/test_controllers.py
```

*Rules layer* (`test_guidance.py`, `test_geometry.py` — 79 tests):

The CV feedback rules are pure functions, so they are driven with synthetic
signals of known amplitude/period and asserted deterministically: every cue
band (width/speed/drift/hand/roll/out-of-step) has a firing case AND a
silence case, plus sad paths — NaN inputs, detection gaps, feet out of frame,
ambiguous gait sides, tracker glitches (>150° windows), palm-flip jumps.
Geometry helpers are checked against hand-built keypoint arrays with
closed-form expected values (angles, normalized offsets, confidence gating).

*Services* (`test_services.py` — 29 tests): repositories are stubbed with
`monkeypatch`, so password verification (bcrypt, legacy SHA-256 accounts, and
the wrong-password path that used to raise a 500), the token lifecycle
(issue/decode/tamper/revoke/expire), email normalisation and the session
privacy rule (trainee vs linked supervisor vs admin, plus what gets audited)
are all tested without a database.

*Controllers* (`test_controllers.py` — 18 tests): real HTTP through FastAPI's
`TestClient` with services stubbed and auth dependencies overridden — status
codes and error mapping (400/401/403/404/409/422/429), the admin-never-
self-service and supervisor-invite gates, and the login throttle.

**2. Frontend unit & component tests** (vitest + testing-library — 37 tests):

```
cd frontend && npm test
```

Covers the session display helpers (mappings + unknown/garbage fallbacks),
Button behaviour (click, disabled, loading), a regression test pinning the
live-session routing rule (supervisor lists must send live sessions to the
watch page, never the replay page), and the cross-tab auth rule: tabs share
localStorage, so signing in as a second account elsewhere must move this tab
to that account rather than leave it rendering pages it can no longer use.
The speech switch is covered both ways: turning it back on has to revive a
synthesiser the browser may have left paused, not just flip a flag. Page-level
suites cover the login role gate (selecting "trainee" must never open a
supervisor account), upload validation and hand-off (format/size rejection
before any bytes move, analysis events landing in the store, the chosen task
type travelling with the request), and the replay timeline's data rules —
events to annotations with tone and mm:ss stamps, supervisor notes merged in,
and an archived session never borrowing the video or events of a newer upload.

**3. RBAC E2E integration tests** (11 tests against the real compose stack):

```
docker compose up -d
pip install pytest requests
pytest backend/tests/test_rbac.py
```

Real HTTP against the running stack — registration gates (admin never
self-service, supervisor invite code), session isolation between trainees,
unlinked-supervisor access, and annotation write permissions. External
dependencies are real here by design (this is the deployment smoke test);
the unit layers above isolate logic without I/O instead of mocking.

## Known limitations

- **Synchronous upload analysis.** `/api/upload/video` normalises the clip
  (≤480p/30 fps H.264, ~15x smaller than phone originals) then runs the CV
  pipeline in the request. Very long clips can still hit the frontend's 300 s
  timeout; production would move this to a background worker with polling.
- **Uploads are analysed before they are normalised.** The rolling check reads
  the hand, which does not survive the downscale: a far-view grip crop loses
  three quarters of its pixels at 480p and hand21 then recovers a knuckle angle
  on 8% of frames instead of 40% — too sparse for the three-second window the
  roll rule needs, so rolling went undetected rather than reported. Analysis
  therefore runs on the original and normalisation happens afterwards, purely
  for the archive; the stored copy is still the small H.264 file every browser
  can play.
- **"Reviewed" means viewed.** The supervisor-review badge flips on the first
  successful supervisor access (audit-derived), not on an explicit sign-off.
- **Tokens in query strings** for `<video>`, thumbnails and the live WebSocket
  (browsers cannot attach headers there); tokens may appear in server logs.
- **In-memory logout blocklist.** Revoked JWTs are forgotten on backend
  restart; fine for a single-instance demo, not for production.
- **Live hand-roll coaching needs the whole body in shot.** The hand landmarks
  come from hand21 run on a crop placed by the pose model's grip keypoint, so a
  close-up of the hand alone gives it nothing to aim at. Detection also scales
  hard with capture resolution — measured 0% at 480 px wide, 29.1% at 960 and
  45.4% at 1280 on the same clip — which is why the hand view captures at 1280 while
  the sweep view stays at 480. (MediaPipe Hands, evaluated as the alternative
  during development, detected 1.0% of frames on the same far-view footage —
  which is why the crop-based cascade was built.)
- **Out-of-step and tempo need feet in frame and an intact stream.** Both gate
  on ankle confidence and on how much of their window actually arrived: a
  correlation over a window that is mostly dropped frames describes the
  dropouts, not the trainee. Simulated at the live sweep rate of 8 fps, they
  stay silent on correct technique up to 25% frame loss and still catch the
  fault at 40%; above that the occasional false cue appears. Sensitivity
  thresholds remain provisional.
- **Tempo cueing has no positive exemplar.** Sweep tempo is judged as the ratio
  of the sweep period to the walking period, both by autocorrelation, and the
  band is silent on all 23 labelled clips. But every trainee filmed so far
  sweeps once per stride, so the band is calibrated only against the negative
  class: it sits where the estimator's noise floor allows a cue, not where an
  O&M specialist says a fault begins. A labelled too-fast or too-slow recording
  is needed before the cue can be trusted to fire correctly.
- **Tempo needs the feet in frame and six seconds of tracking.** No ankles, an
  implausible stride period, or a gait the detector is not tracking cleanly all
  suppress it, by design — the alternative is timing the sweep against noise.
