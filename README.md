# CaneCoach

A remote cane-guidance and supervision platform for vision-impaired mobility
training. COMP9900 26T2, Project 31 — Team F15C-DONUT.

A trainee practises long-cane technique in front of a standard webcam; the
platform runs real-time computer vision (hand rolling, sweep width, sweep
speed, out-of-step gait coordination) and speaks immediate corrective
feedback. A supervisor can watch live sessions remotely, replay recordings
with every cue on the timeline, and curate the AI's feedback.

**Documentation:** [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md) (plain-language,
for trainees & supervisors) · [`docs/CLIENT_HANDOVER.md`](docs/CLIENT_HANDOVER.md)
(architecture, operations, design decisions) · [`docs/API.md`](docs/API.md)
(API contract)

## Stack

| Layer    | Tech                                                        |
|----------|-------------------------------------------------------------|
| Frontend | React 18 + Vite, react-router (role-split: trainee / supervisor) |
| Backend  | FastAPI, layered (controllers / services / repositories)    |
| Database | PostgreSQL                                                  |
| CV       | Distilled 14-kpt YOLO11n-pose (ONNX Runtime, CPU) + MediaPipe Hands + rule-based guidance |
| Infra    | Docker Compose, GitHub Actions CI                           |

Architecture follows the proposal: backend layers (Fig 7), frontend portals
(Fig 6), data model (Fig 8), CV pipeline (Fig 9).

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
frontend/src/  pages/ auth/ api.js App.jsx
cv/            real-time CV pipeline (Nelson — Sprint 2 spike)
db/init.sql    schema + seed
```

See `CONTRIBUTING.md` for the git workflow.

## Tests

RBAC integration tests run against the compose stack:

```
docker compose up -d
pip install pytest requests
pytest backend/tests/test_rbac.py
```

They cover registration gates (admin never self-service, supervisor invite
code), session isolation between trainees, unlinked-supervisor access, and
annotation write permissions.

## Known limitations

- **Synchronous upload analysis.** `/api/upload/video` normalises the clip
  (≤480p/30 fps H.264, ~15x smaller than phone originals) then runs the CV
  pipeline in the request (~1.3x real-time on CPU after normalisation). Very
  long clips can still hit the frontend's 300 s timeout; production would move
  this to a background worker with polling.
- **"Reviewed" means viewed.** The supervisor-review badge flips on the first
  successful supervisor access (audit-derived), not on an explicit sign-off.
- **Tokens in query strings** for `<video>`, thumbnails and the live WebSocket
  (browsers cannot attach headers there); tokens may appear in server logs.
- **In-memory logout blocklist.** Revoked JWTs are forgotten on backend
  restart; fine for a single-instance demo, not for production.
- **Out-of-step detection needs feet in frame.** The gait rule gates on ankle
  confidence and disables itself when feet leave the picture; sensitivity
  thresholds are provisional. The tempo rule is currently an absolute
  threshold rather than step-matched.
