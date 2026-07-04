# Contributing — team workflow

## Branching (GitHub Flow)

- `main` is protected and always deployable. No direct pushes.
- One feature branch per Jira story, named by issue key:
  `feature/CC-1-trainee-registration`, `feature/CC-4-rbac`, `spike/cv-feasibility`.
- Commit messages start with the key: `CC-4: enforce role check on session routes`.

## Pull requests

1. Branch off latest `main`.
2. Open a PR; CI must pass.
3. At least 1 reviewer approves (backend: Yiyang ↔ Alexander; frontend: Baole ↔ Miaowei).
4. Squash-merge into `main`.

## Directory ownership (avoid conflicts)

| Area                     | Owner               |
|--------------------------|---------------------|
| `backend/app` (auth/infra) | Yiyang            |
| `backend/app` (sessions/data) | Alexander      |
| `frontend` (trainee)     | Baole               |
| `frontend` (supervisor)  | Miaowei             |
| `cv/`                    | Nelson              |
| `docs/`                  | Yijun               |

## Sprint 1 stories

CC-1 register · CC-2 login/logout · CC-3 supervisor trainee list · CC-4 RBAC ·
CC-5 session create · CC-6 live webcam · CC-23 deployment/CI.

Agree the API contract at sprint planning so frontend can mock while backend builds.
