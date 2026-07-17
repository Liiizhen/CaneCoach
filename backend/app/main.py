"""
CaneCoach FastAPI entrypoint.

Layered backend (see proposal Fig 7):
    controllers/   -> REST + WebSocket boundary
    services/      -> business logic
    repositories/  -> PostgreSQL data access
    db.py          -> connection helper

Sprint 1 ships the foundation: accounts/RBAC (E1), typed sessions (E2),
deployment (E6.3). Real-time CV (E3/E4) and feedback/validation (E5) land in
Sprint 2/3 — their routers are stubbed so teammates can fill them in.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.controllers import auth, feedback, health, sessions, supervisor

app = FastAPI(title="CaneCoach API", version="0.1.0")

# TODO (Yiyang): lock CORS down to the deployed frontend origin before release.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(supervisor.router)
app.include_router(feedback.router)

# TODO (Sprint 2/3): include the validation router here.
