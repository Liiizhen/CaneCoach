# CaneCoach — Client Handover Documentation

> Audience: our client and any engineer who operates or extends CaneCoach after
> the capstone concludes. Companion pages: [`API.md`](API.md) (living API
> contract), repo `README.md` (quick start), `CONTRIBUTING.md` (dev workflow).

## 1. What the system does

CaneCoach coaches long-cane technique for vision-impaired mobility training.
A trainee practises in front of a standard webcam; the platform runs real-time
computer vision and speaks immediate corrective cues. A supervisor (O&M
specialist) can review archived sessions, curate the AI's cues, and leave
timestamped annotations. Recording is used only for consented review.

Three coached skills, per the agreed scope:
1. **Wrist rolling** (close-up hand view) — rolling is a fault to correct
2. **Sweep width** (far view) — cane arc coverage relative to shoulder width
3. **Sweep rhythm/speed** (far view)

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
  │        │     ├─ close-up: MediaPipe Hands / RTMPose hand cascade
  │        │     └─ rules layer → spoken-cue events (FarGuidance/NearGuidance)
  │        └── media store (archived session videos + thumbnails)
  ▼
PostgreSQL (users, sessions, events, annotations)
```

- All services are containerised; `docker compose up --build` boots the stack.
- Live path: browser streams 480p JPEG over WS with backpressure; backend
  returns keypoints + biomechanical angles + guidance events per frame; the
  frontend draws the skeleton overlay on canvas and speaks cues (TTS).
- Upload path: multipart video → synchronous analysis → timestamped events
  rendered on a replay timeline.

## 3. Key design decisions (what & why)

| Decision | Why |
|---|---|
| **Single distilled 14-kpt model** (person + cane grip/tip + ankles) instead of separate person-pose + cane detector | One forward pass: 13 ms CPU vs ~99 ms for the two-model stack; ankles enable gait (out-of-step) coaching next |
| **Wrist as the sweep pivot** (not the grip) | Biomechanically the motion rotates about the wrist joint; measured closer agreement with instructor judgement |
| **Rule-based feedback layer, not a classifier** | Cues must be explainable to trainees and auditable by supervisors; rules (macro-F1 0.85) also beat SVM/NB under our data scarcity |
| **Variance-based rolling detection** (knuckle-angle variance over a window, threshold 60°) | Invariant to cross-domain model bias — validated zero-shot on the client's own clips (faulty ≈77° vs correct 15–34°) |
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

- **Domain coverage:** perception is trained on outdoor, full-body footage
  (public cane dataset + our own clips + client clips). Indoor/webcam close-range
  scenes degrade keypoint precision; a multi-person, multi-environment data
  collection and retrain is the planned mitigation.
- **Out-of-step (cane–gait coordination) rule** is not yet enabled: ankle
  keypoints are live in the model, but the heel-strike rule awaits client
  walking footage with feet in frame for validation.
- Upload analysis is synchronous (long videos block the request; acceptable at
  current scale, queue-based workers are the upgrade path).
- MediaPipe detection rate differs between macOS hosts and Apple-Silicon
  containers (documented; x86 deployment unaffected).
- One npm advisory remains open by choice: React Router's RSC-mode CSRF does
  not apply to our SPA usage; upgrading to the next major router version is
  deferred until after the final demo.

## 6. Handover plan

| Item | Content |
|---|---|
| Documentation | This page, `API.md`, `README.md`, `CONTRIBUTING.md`, proposal & sprint reports |
| Code & models | GitHub repository (full history, PRs, CI) + Hugging Face model/dataset archive |
| Handover meeting | Walkthrough of architecture, operations, and the retrain playbook; Q&A |
| Topics to agree | Hosting/ownership transfer, data-consent handling for recorded sessions, future-work priorities (gait rule, generalization retrain, async analysis) |
| Continuation | Team position on post-semester involvement to be confirmed at the final demo |
