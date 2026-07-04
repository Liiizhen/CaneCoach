# CaneCoach

A remote cane-guidance and supervision platform for vision-impaired mobility
training. COMP9900 26T2, Project 31 — Team F15C-DONUT.

A trainee practises long-cane technique in front of a standard webcam; the
platform runs real-time computer vision (hand rolling, sweep width, sweep speed)
and speaks immediate corrective feedback. A supervisor can live-monitor.

## Stack

| Layer    | Tech                                                        |
|----------|-------------------------------------------------------------|
| Frontend | React 18 + Vite, react-router (role-split: trainee / supervisor) |
| Backend  | FastAPI, layered (controllers / services / repositories)    |
| Database | PostgreSQL                                                  |
| CV       | MediaPipe + YOLO-nano + OpenCV (Sprint 2)                   |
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

## This is a scaffold

Sprint 1 foundation only. Endpoints/pages are thin slices or `TODO`-marked
stubs, tagged with the owning teammate and Jira key. See `CONTRIBUTING.md` for
the git workflow.
