# Contributing — team workflow

## Branching

- `main` is protected and always deployable; it only receives release merges
  from `develop`. No direct pushes.
- `develop` is the integration branch. One feature branch per Jira story,
  branched off `develop` and named by issue key:
  `F15CDONUT-38-out-of-step-rule`, `F15CDONUT-21-supervisor-live-watch`.
  (Sprint 1 predates the Jira project and used proposal keys: `feature/CC-4-rbac`.)
- Commit messages reference the key where one exists.

## Pull requests

1. Branch off latest `develop`.
2. Open a PR into `develop`; CI must pass.
3. At least 1 reviewer approves (backend: Yiyang ↔ Alexander; frontend: Baole ↔ Miaowei).
4. Squash-merge. `develop` is merged to `main` as a release at each demo/submission.

## Directory ownership (avoid conflicts)

| Area                     | Owner               |
|--------------------------|---------------------|
| `backend/app` (auth/infra) | Yiyang            |
| `backend/app` (sessions/data) | Alexander      |
| `frontend` (trainee)     | Baole               |
| `frontend` (supervisor)  | Miaowei             |
| `backend/app/cv`         | Nelson              |
| `docs/`                  | Yijun               |

## Sprint 1 stories

CC-1 register · CC-2 login/logout · CC-3 supervisor trainee list · CC-4 RBAC ·
CC-5 session create · CC-6 live webcam · CC-23 deployment/CI.

Agree the API contract at sprint planning so frontend can mock while backend builds.
