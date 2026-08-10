# CaneCoach — Client Handover Documentation

> Audience: our client and any engineer who operates or extends CaneCoach after
> the capstone concludes. Companion pages: [`API.md`](API.md) (living API
> contract), [`INSTALL.md`](INSTALL.md) (installation manual),
> [`TUNING.md`](TUNING.md) (retuning the thresholds), [`USER_GUIDE.md`](USER_GUIDE.md) (plain-language guide for
> trainees and supervisors), repo `README.md` (quick start), `CONTRIBUTING.md`
> (dev workflow).

## 1. What the system does

CaneCoach coaches long-cane technique for vision-impaired mobility training.
A trainee practises in front of a standard webcam; the platform runs real-time
computer vision and speaks immediate corrective cues. A supervisor (O&M
specialist) can review archived sessions, curate the AI's cues, and leave
timestamped annotations. Recording is used only for consented review.

Coached skills, per the agreed scope:
1. **Wrist rolling** (same full-body framing as the sweep view) — rolling is
   a fault to correct. The hand is located by the pose model first and read
   from a crop around the grip, so the trainee does not have to hold their
   hand up to the camera
2. **Sweep width** (far view) — cane arc coverage relative to shoulder width
3. **Sweep rhythm/speed** (far view) — judged as the ratio of the sweep period
   to the walking period (one sweep per stride = 1.0), both measured by
   autocorrelation. *The band is calibrated only against correctly-paced
   footage: no labelled speed-fault exemplar exists, so it is set at the
   estimator's noise floor rather than at a clinically meaningful boundary*
4. **Out-of-step / cane–gait coordination** (far view) — the cane tip should
   tap opposite the stepping foot, per the client's written definition

Deployment expectations confirmed with the client (3 Aug meeting): compute
runs **server-side** so results are identical on every client device; clients
only capture video and receive feedback. End-to-end feedback latency must stay
under **200 ms** — measured on the local Docker deployment as a round trip from
sending a frame to receiving the result: **23 ms** median for the sweep view and
**56 ms** for the hand view, which runs two models. Desktop and
laptop browsers are in scope (verified on macOS and Windows); mobile phones
are not required. One active user at a time is sufficient capacity.

## 2. Architecture

```
Browser (React SPA, role-split portals)
  │  HTTPS / WebSocket (live JPEG frames ~8fps)
  ▼
nginx (static frontend + reverse proxy, 500MB upload tuning)
  │
  ▼
FastAPI backend — controllers / services / repositories
  │        │
  │        ├── CV pipeline (ONNX Runtime CPU; no torch in image)
  │        │     ├─ far view: student14 pose model (person + cane, 14 kpts)
  │        │     ├─ hand roll: hand21 (distilled 21-kpt) on a
  │        │     │             pose-located grip crop
  │        │     └─ rules layer → spoken-cue events (FarGuidance/NearGuidance)
  │        └── media store (archived session videos + thumbnails)
  ▼
PostgreSQL (users, sessions, events, annotations)
```

- All services are containerised; `docker compose up --build` boots the stack.
- Live path: browser streams 480p JPEG over WS with backpressure; backend
  returns keypoints + biomechanical angles + guidance events per frame; the
  frontend draws the skeleton overlay on canvas and speaks cues (TTS).
- Upload path: multipart video → synchronous analysis on the original →
  ffmpeg normalisation for the archive (≤480p/≤30 fps H.264: phone uploads
  shrink ~15x and every archive plays in every browser) → timestamped events
  rendered on a replay timeline. Analysis comes first because the wrist-rolling
  check reads the hand, which does not survive the downscale.

## 3. Key design decisions (what & why)

| Decision | Why |
|---|---|
| **Single distilled 14-kpt model** (person + cane grip/tip + ankles) instead of off-the-shelf perception | One forward pass at 13 ms CPU, distilled from a 170 ms teacher stack that only ever runs offline. No public model reports the cane's grip and tip, which every rule needs, so no off-the-shelf combination was viable at any speed. Ankles came with the same model and enabled gait coaching |
| **Wrist as the sweep pivot** (not the grip) | Biomechanically the motion rotates about the wrist joint; measured closer agreement with instructor judgement |
| **Rule-based feedback layer, not a classifier** | Cues must be explainable to trainees and auditable by supervisors; rules (macro-F1 0.85) also beat SVM/NB under our data scarcity |
| **Variance-based rolling detection** (knuckle-angle standard deviation over a 3 s window, threshold 100°) | Invariant to cross-domain model bias — true rolling measures 104–142° across both filming setups while steady sweeping stays at 15–93°. The threshold was raised from 60° after a second setup showed higher baseline knuckle jitter; windows above 150° are rejected as tracker glitches, since a wrist cannot oscillate that fast |
| **hand21 on a pose-located crop, not MediaPipe on the frame** | MediaPipe looks for a hand in the whole scene and barely finds one at practice distance — streamed live it returned landmarks on 1.0% of frames of our own rolling clip and 56.4% of the client's, against 45.4% and 100% for hand21. Locating the grip with the pose model first is what makes the hand readable at 4–6 m, and it means the trainee never has to hold their hand to the camera |
| **ONNX Runtime CPU-only backend** | No GPU requirement for deployment; models are env-swappable (`STUDENT_ONNX`) for A/B testing |
| **Supervisor cue curation** | A human stays over every AI cue before it reaches formal review — accuracy and accountability |
| **Per-keypoint confidence gating (0.3)** | The model reports honest uncertainty (e.g. feet out of frame); rules and UI silently skip low-confidence points rather than guessing |

## 4. Operating the system

- **Run:** `docker compose up --build` → frontend `:8080`, API `:5000` (docs at `/docs`)
- **Accounts:** trainee self-registration; supervisor registration requires the
  invite code (`SUPERVISOR_INVITE_CODE` env); no self-service admin
- **Model swap:** point `STUDENT_ONNX`/`STUDENT_SIZE` at another export; kpt
  count is auto-detected
- **CI:** every PR builds the stack, boots it, and runs the 11-test RBAC E2E
  suite; frontend is built and security-audited (`npm audit`, fail on critical)
- **Model provenance:** training datasets, benchmark logs and all model
  versions are archived on Hugging Face (`Liiizhen/canecoach-cane-raw`);
  training/labeling scripts accompany each model version

## 5. Known limitations (honest list)

- **Coaching assumes the far-view framing:** the far rules read a torso axis and
  shoulder-normalised offsets, so they need the trainee square to the camera
  with the whole body in shot (about 4–6 m back). Measured on the client's
  labelled set, the system is silent on five of the six good-technique clips;
  the sixth is filmed close and side-on with the upper body cropped and still
  produces cues. Camera guidance is in the user guide, but a framing check that
  refuses to coach on an unusable shot is future work.
- **Hand-roll detection is the weakest link at distance.** The hand occupies a
  few dozen pixels at practice range, so the landmark model reads it on 100% of
  frames in the client's footage but only 45.4% in our own, filmed further back.
  The rolling verdict needs a sustained window of samples, so a clip filmed too
  far away produces silence rather than a wrong answer — which is the safe
  failure, but it is still a missed fault. Filming closer, better light, and a
  hand-specific retrain on far-view crops are the mitigations in that order.
- **Domain coverage:** perception is trained on outdoor, full-body footage
  (public cane dataset + our own clips + client clips). Indoor/webcam close-range
  scenes degrade keypoint precision; a multi-person, multi-environment data
  collection and retrain is the planned mitigation.
- **Out-of-step rule needs feet in frame:** ankle keypoints gate on a 0.5
  confidence threshold, so the rule silently disables itself when the trainee
  stands too close for their feet to be visible (by design — pose models
  hallucinate out-of-frame joints). Camera-placement guidance is in the user
  guide; sensitivity thresholds remain provisional pending broader footage.
- Upload analysis is synchronous (long videos block the request; the ffmpeg
  normalisation pass roughly halves analysis time, and queue-based workers
  remain the upgrade path for long recordings).
- One npm advisory remains open by choice: React Router's RSC-mode CSRF does
  not apply to our SPA usage; the router major-version upgrade is left to a
  maintenance window rather than the submission freeze.

## 6. Handover plan

| Item | Content |
|---|---|
| Documentation | This page, `INSTALL.md`, `TUNING.md`, `API.md`, `USER_GUIDE.md`, `README.md`, `CONTRIBUTING.md`, proposal & sprint reports |
| Code & models | Source (full history, CI): <https://github.com/Liiizhen/CaneCoach> · Models/datasets/benchmark logs: <https://huggingface.co/datasets/Liiizhen/canecoach-cane-raw> (private — access granted on request; ownership transfer offered) |
| Handover meeting | Walkthrough of architecture, operations, and the retrain playbook; Q&A |
| Topics to agree | Hosting/ownership transfer, data-consent handling for recorded sessions, future-work priorities (gait rule, generalization retrain, async analysis) |
| Continuation | Active development concluded with the capstone term. The team remains reachable by email for handover questions while the O&M team evaluates the prototype; everything needed to continue without us — documentation, retuning toolkit, model registry — is part of this handover |
