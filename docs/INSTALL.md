# CaneCoach — Installation Manual

COMP9900 26T2 · Project 31 · Team F15C-DONUT

This manual is all a tester needs to build and run CaneCoach from the
submitted zip. No GPU, no model downloads and no internet access are required
once the image layers are built — the trained models ship inside the archive.

## 1. Prerequisites

| Requirement | Notes |
|---|---|
| Docker Desktop (or Docker Engine + Compose v2) | macOS, Windows or Linux. Verified on macOS 15 and Windows 11. |
| ~4 GB free disk | Image layers plus the bundled ONNX models. |
| A modern browser | Chrome, Edge or Safari. A webcam is needed only for live practice. |

Check Docker is ready:

```bash
docker --version
docker compose version
```

## 2. Build and run

From the folder containing `docker-compose.yml`:

```bash
docker compose up --build
```

The first build takes a few minutes (Python and Node dependencies). The stack
is up when the logs settle and the backend reports it is listening on 5000.

| Service | URL |
|---|---|
| Frontend (the app) | http://localhost:8080 |
| Backend API | http://localhost:5000 |
| Interactive API docs | http://localhost:5000/docs |
| Health check | http://localhost:5000/api/health |

PostgreSQL is published on `5432`; the schema and seed data are loaded
automatically from `db/init.sql` on first start.

Stop the stack with `Ctrl-C`, or `docker compose down`. Add `-v` to also drop
the database and archived-video volumes for a completely clean re-run.

## 3. Signing in

Seed accounts (password `password` for both):

| Role | Email |
|---|---|
| Trainee | `trainee@example.com` |
| Supervisor | `supervisor@example.com` |

Pick the matching role on the login form — the selected role must match the
account, otherwise sign-in is rejected.

New trainees can self-register. Registering a supervisor requires the invite
code `DONUT-COACH-2026` (set by `SUPERVISOR_INVITE_CODE` in
`docker-compose.yml`). There is no self-service admin registration.

## 4. Testing the system

A five-minute walkthrough that exercises every major feature:

1. **Live practice** — sign in as the trainee → *Practice* → allow camera
   access → *Start*. The skeleton overlay tracks you and cues are spoken as
   faults are detected. *Stop* archives the session.
2. **Upload analysis** — *Record* → *Upload a video* → choose any clip of a
   person walking with a cane. It is normalised, analysed, and opens on a
   replay timeline with every cue pinned to its timestamp.
3. **History and replay** — *History* → open a session → cues on the timeline
   are clickable and seek the video.
4. **Live supervision** — in a second browser profile, sign in as the
   supervisor, link the trainee by email under *Trainees*, then open the
   trainee's live session from the dashboard to watch the same frames and
   cues in real time.
5. **Cue curation** — after the trainee stops, open the session under
   *Reviews*: an AI cue can be edited or removed, and timestamped notes added.
   The trainee sees the curated version.

## 5. Automated tests

Three layers, all run by CI on every push (`.github/workflows/ci.yml`). Full
descriptions of what each layer covers are in `README.md`.

```bash
# 1. Backend unit tests (126) — no database needed
cd backend && pip install pytest httpx2
pytest tests/test_guidance.py tests/test_geometry.py \
       tests/test_services.py tests/test_controllers.py

# 2. Frontend unit and component tests (37)
cd frontend && npm install && npm test

# 3. RBAC end-to-end tests (11) — against the running stack
docker compose up -d
pip install pytest requests
pytest backend/tests/test_rbac.py
```

## 6. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `port is already allocated` | Something else uses 8080, 5000 or 5432. Stop it, or change the left-hand side of the `ports` mapping in `docker-compose.yml`. |
| Camera never turns on | The browser blocked access, or another app holds the camera. Allow the permission and reload; `localhost` is treated as a secure origin, so no HTTPS is needed. |
| Login fails for a seeded account | The database volume predates a schema change. Run `docker compose down -v && docker compose up --build`. |
| Upload returns "could not be read as a video" | The file is not a video the server can decode. Any H.264 MP4 or MOV works. |
| Build fails pulling base images | Docker has no network access on first build. Connect once so the base images can be pulled; afterwards the stack runs offline. |

## 7. Configuration reference

Environment variables are set in `docker-compose.yml`; none need changing for
local testing.

| Variable | Default | Purpose |
|---|---|---|
| `SUPERVISOR_INVITE_CODE` | `DONUT-COACH-2026` | Invite code required to register a supervisor |
| `JWT_SECRET` | dev placeholder | Token signing key — must be overridden for any non-local deployment |
| `STUDENT_ONNX` | `student14_320.onnx` | Pose model used by the CV pipeline; swappable without a code change |
| `STUDENT_SIZE` | `320` | Inference resolution of that model |
| `VIDEOS_DIR` | `/app/videos` | Archive location inside the container (a named volume) |
