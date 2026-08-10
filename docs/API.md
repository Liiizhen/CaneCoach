# CaneCoach API — Living Contract

> Source of truth is the FastAPI OpenAPI schema, auto-generated from the code:
> **interactive docs at `http://localhost:5000/docs`** (Swagger UI) and
> `http://localhost:5000/openapi.json`. This page is the human-readable summary
> that frontend and backend agree against; update it in the same PR as any
> endpoint change. Every request/response example below is copy-pasteable.

Auth: bearer token from `/api/auth/login`, sent as `Authorization: Bearer <token>`.
Roles: `trainee`, `supervisor` (registration with `supervisor` requires the invite
code, env `SUPERVISOR_INVITE_CODE`). RBAC is enforced server-side and covered by
`backend/tests/test_rbac.py` (11 E2E tests, run by CI on every PR).

## Health

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | — | liveness; CI boot-gate uses this |

## Auth — `/api/auth`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/register` | — | `{full_name, email, password, role, invite_code?}`; `role=supervisor` requires valid `invite_code`; no self-service admin |
| POST | `/login` | — | `{email, password}` → `{token, user}` |
| POST | `/logout` | ✅ | invalidates token |
| GET | `/me` | ✅ | current user profile |

**Example** (runnable against the local stack as-is):
```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"trainee@example.com","password":"password"}'
```
```json
{"token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…",
 "user": {"id": 1, "full_name": "Demo Trainee",
          "email": "trainee@example.com", "role": "trainee"}}
```

## Sessions — `/api/sessions`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `` (root) | ✅ | create practice session `{task_type: "sweep"|"hand"}` |
| GET | `` (root) | ✅ | list own sessions (trainee) / accessible sessions (supervisor) |
| GET | `/{session_id}` | ✅ owner/supervisor | session detail incl. state |
| DELETE | `/{session_id}` | ✅ owner | delete session + archived media |
| POST | `/{session_id}/stream/start` | ✅ owner | begin live streaming state |
| POST | `/{session_id}/stream/stop` | ✅ owner | end live session, archive video |
| WS | `/api/sessions/{session_id}/stream/ws?token=` | ✅ owner, via query token | browser sends 480p JPEG frames (~8 fps, backpressure); server returns per-frame `{task, t, kpts[14], angle/roll, events[]}` |
| WS | `/api/sessions/{session_id}/stream/watch?token=` | ✅ linked supervisor/admin, via query token | read-only live monitor: receives the same frames, keypoints and cues the trainee sees; cannot stream into the session |

**Live WS frame reply (sweep)**
```json
{"task": "sweep", "t": 12.34, "kpts": [[x, y, conf] × 14],
 "angle": -18.7, "events": [{"kind": "width", "cue": "a little wider", "value": 0.42}]}
```
`kpts` schema: `0 L_sh 1 R_sh 2 L_hip 3 R_hip 4 L_wrist 5 R_wrist 6 grip 7 tip
8 L_elbow 9 R_elbow 10 L_shoulder_edge 11 R_shoulder_edge 12 L_ankle 13 R_ankle`
(normalized; consumers must gate on per-kpt `conf ≥ 0.3`).

## Upload analysis & feedback — `/api`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/upload/video` | ✅ | multipart video (≤500 MB, nginx-tuned); synchronous CV analysis → timestamped feedback events |
| GET | `/video-analysis/history` | ✅ | past analyses (History hub) |
| GET | `/videos/{session_id}` | ✅ owner/supervisor | archived session video, seekable (mp4 for normalised uploads, webm for live recordings) |
| GET | `/videos/{session_id}/thumb` | ✅ | thumbnail |
| GET | `/sessions/{session_id}/events` | ✅ | CV feedback events for replay timeline |
| PATCH | `/events/{event_id}` | ✅ supervisor | curate an AI cue (edit/approve) |
| DELETE | `/events/{event_id}` | ✅ supervisor | remove a false cue |
| GET | `/sessions/{session_id}/annotations` | ✅ | supervisor annotations for a session |
| POST | `/sessions/{session_id}/annotations` | ✅ supervisor | add timestamped annotation |
| PATCH | `/annotations/{annotation_id}` | ✅ author | edit annotation |
| DELETE | `/annotations/{annotation_id}` | ✅ author | delete annotation |

## Supervisor — `/api/supervisor`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/trainees` | ✅ supervisor | linked trainees |
| POST | `/trainees` | ✅ supervisor | link a trainee |
| DELETE | `/trainees/{trainee_id}` | ✅ supervisor | unlink |

## CV model contract

Backend perception runs on ONNX Runtime CPU only (no torch in the image).
The student pose model is env-swappable without code changes:

| Env | Default | Meaning |
|---|---|---|
| `STUDENT_ONNX` | `student14_320.onnx` | 14-kpt person+cane model (ankles enable gait rules) |
| `STUDENT_SIZE` | `320` | letterbox input size |

`_decode` infers keypoint count from the model output (`(C−5)/3`), so 12-kpt and
14-kpt exports are interchangeable for A/B tests.

## Error conventions

- `401` missing/invalid token · `403` role or ownership violation (RBAC-tested)
- `404` resource not found or not visible to the caller
- Validation errors: FastAPI standard `422` with field detail
