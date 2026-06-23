"""
AccessControlService (RBAC) — CC-4 (US1.4), CC-9 supervisor scoping.

Centralises role rules: trainees see only their own sessions; supervisors see
only linked trainees. Wire as a FastAPI dependency on protected routers.

Stub only — Yiyang implements token decoding + the FastAPI Depends() guard.
"""


def require_role(*allowed_roles: str):
    """TODO (Yiyang): return a FastAPI dependency that decodes the JWT, checks the
    role is in allowed_roles, and raises 401/403 otherwise. Write one audit-log
    entry per denied access (CC-4 acceptance criteria)."""
    raise NotImplementedError("RBAC dependency — CC-4")


def can_access_session(user: dict, session: dict) -> bool:
    """TODO (Yiyang): True if user owns the session, or is a supervisor linked to
    the owner. Used by session/feedback/validation routes."""
    raise NotImplementedError("session access check — CC-4")
