# Sprint 1 Minimal Backend/API Alignment

This document keeps the API contract aligned with the current scaffold and avoids unnecessary renaming. Sprint 1 should prefer small compatible changes over redesigning the data model.

## 1. Scope

### Sprint 1 Required

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout

POST /api/sessions
GET  /api/sessions/{session_id}

GET  /api/health
```

### Sprint 1 Agreed Stub / Optional

```text
GET  /api/auth/me
GET  /api/sessions

POST /api/sessions/{session_id}/stream/start
POST /api/sessions/{session_id}/stream/stop

GET  /api/supervisor/trainees
```

### Sprint 2/3 Later

```text
POST /api/sessions/{session_id}/camera-check/start
GET  /api/sessions/{session_id}/framing-status

GET  /api/sessions/{session_id}/feedback-events
POST /api/dev/sessions/{session_id}/feedback-events

GET  /api/supervisor/live-sessions
GET  /api/supervisor/sessions/{session_id}/feedback-timeline
```

## 2. Naming Rules

- Keep backend/API JSON fields in `snake_case`.
- Keep database IDs as integers for Sprint 1.
- Keep auth login response field as `token` to match the current frontend.
- Keep session `task_type` as `hand | sweep`.
- Use feedback event types later for detailed CV outcomes such as `hand_roll_detected`, `sweep_width_too_narrow`, and `sweep_speed_too_fast`.

## 3. Data Models

### User

```json
{
  "id": 1,
  "full_name": "Alex Chen",
  "email": "alex@example.com",
  "role": "trainee"
}
```

Allowed `role` values:

```text
trainee
supervisor
admin
```

Sprint 1 frontend registration should expose only:

```text
trainee
supervisor
```

`admin` may remain a backend/database role but does not need a public registration option.

### Practice Session

```json
{
  "id": 1,
  "owner_id": 1,
  "task_type": "hand",
  "status": "live",
  "consented_recording": false,
  "started_at": "2026-06-23T08:31:00Z"
}
```

Allowed `task_type` values:

```text
hand
sweep
```

Allowed current `status` values:

```text
live
ended
```

Do not split sessions into `hand_roll`, `sweep_width`, and `sweep_speed` in Sprint 1. Those should be feedback/event categories later.

### Feedback Event

Feedback events are not required for Sprint 1 implementation, but this shape can be used for Sprint 2 stubs or mock data:

```json
{
  "id": 1,
  "session_id": 1,
  "kind": "width",
  "cue": "A little wider.",
  "value": 0.72,
  "confidence": 0.86,
  "t_ms": 5200
}
```

Allowed `kind` values from the current schema:

```text
roll
width
speed
```

## 4. Auth API

### Register

```text
POST /api/auth/register
```

Request:

```json
{
  "full_name": "Alex Chen",
  "email": "alex@example.com",
  "password": "password",
  "role": "trainee"
}
```

Response:

```json
{
  "id": 1,
  "full_name": "Alex Chen",
  "email": "alex@example.com",
  "role": "trainee"
}
```

Notes:

- `full_name` is optional for compatibility.
- Duplicate email returns `409`.

### Login

```text
POST /api/auth/login
```

Request:

```json
{
  "email": "alex@example.com",
  "password": "password"
}
```

Response:

```json
{
  "token": "jwt-or-current-token-string",
  "user": {
    "id": 1,
    "full_name": "Alex Chen",
    "email": "alex@example.com",
    "role": "trainee"
  }
}
```

Notes:

- Keep the field name `token` for Sprint 1 frontend compatibility.
- Backend should later replace the current stub token with a real signed JWT.
- Invalid credentials return `401`.

### Logout

```text
POST /api/auth/logout
```

Response:

```json
{
  "status": "logged_out"
}
```

## 5. Sessions API

### Create Session

```text
POST /api/sessions
```

Current compatible request:

```json
{
  "owner_id": 1,
  "task_type": "hand"
}
```

Preferred secure request after JWT/RBAC is implemented:

```json
{
  "task_type": "hand"
}
```

Response:

```json
{
  "id": 1,
  "owner_id": 1,
  "task_type": "hand",
  "status": "live",
  "started_at": "2026-06-23T08:31:00Z"
}
```

Notes:

- Sprint 1 security completion should stop trusting frontend-provided `owner_id`.
- Once JWT is wired, `owner_id` must come from the authenticated user.

### Get Session

```text
GET /api/sessions/{session_id}
```

Response:

```json
{
  "id": 1,
  "owner_id": 1,
  "task_type": "sweep",
  "status": "live",
  "started_at": "2026-06-23T08:31:00Z"
}
```

Expected auth behavior after RBAC is implemented:

```text
401 unauthenticated
403 authenticated but not allowed to access this session
404 session not found
```

## 6. Supervisor API

`GET /api/supervisor/trainees` is useful for Sprint 1 alignment, but may remain a stub if time is tight.

Suggested response:

```json
[
  {
    "id": 1,
    "full_name": "Alex Chen",
    "email": "alex@example.com",
    "linked_at": "2026-06-23T08:31:00Z"
  }
]
```

## 7. Error Shape

Use FastAPI's simple default style:

```json
{
  "detail": "invalid credentials"
}
```

Recommended common status codes:

```text
400 invalid request
401 unauthenticated or invalid credentials
403 authenticated but forbidden
404 not found
409 duplicate email or duplicate link
```

## 8. Frontend Flow

Trainee Sprint 1 flow:

```text
register/login
choose hand or sweep
create session
open live session page
camera preview starts locally
```

Supervisor Sprint 1 flow:

```text
login
open supervisor home
view linked trainees when API is available
```

## 9. Do Not Change In Sprint 1 Unless Needed

- Do not rename `task_type` to `practiceType`.
- Do not rename `owner_id` to `traineeId`.
- Do not rename `token` to `access_token`.
- Do not switch integer IDs to string IDs such as `user_001`.
- Do not split `hand` and `sweep` sessions into separate width/speed/roll session types.
- Do not require `full_name`; keep it optional.
