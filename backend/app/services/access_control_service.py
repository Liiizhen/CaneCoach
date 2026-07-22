"""Access control helpers for JWT authentication and role/session RBAC."""
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.repositories import audit_repository, user_repository
from app.services import auth_service

bearer_scheme = HTTPBearer(auto_error=False)


def _credentials_token(credentials: HTTPAuthorizationCredentials | None) -> str:
    # We disable FastAPI's auto error so every protected route returns the same
    # simple 401 shape when the Bearer token is missing or malformed.
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="authentication required")
    return credentials.credentials


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    # JWT proves who the caller claims to be; this DB lookup makes sure the user
    # still exists and gives downstream code the latest role/full_name.
    token = _credentials_token(credentials)
    payload = auth_service.decode_token(token)
    if payload is None:
        raise HTTPException(status_code=401, detail="invalid or expired token")
    user = user_repository.get_by_id(int(payload["sub"]))
    if user is None:
        raise HTTPException(status_code=401, detail="invalid or expired token")
    return user


def get_current_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str:
    return _credentials_token(credentials)


def public_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "full_name": user.get("full_name"),
        "email": user["email"],
        "role": user["role"],
    }


def require_role(*allowed_roles: str):
    # Usage: Depends(require_role("trainee")). It keeps role checks boring and
    # consistent across controllers.
    def dependency(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed_roles:
            audit_repository.create(user["id"], None, "role_denied")
            raise HTTPException(status_code=403, detail="insufficient role")
        return user

    return dependency


def can_access_session(user: dict, session: dict) -> bool:
    # This is the core privacy rule for Sprint 1:
    # trainees see themselves, supervisors see linked trainees, admins see all.
    if user["role"] == "admin":
        return True
    if user["role"] == "trainee":
        return session["owner_id"] == user["id"]
    if user["role"] == "supervisor":
        trainees = user_repository.list_linked_trainees(user["id"])
        return any(trainee["id"] == session["owner_id"] for trainee in trainees)
    return False


def require_session_access(user: dict, session: dict, action: str = "session_access") -> None:
    if can_access_session(user, session):
        # Successful supervisor reads are audited too: they drive the
        # "reviewed by supervisor" flag on the trainee's history.
        if user["role"] == "supervisor":
            audit_repository.create(user["id"], session["id"], action)
        return
    # Failed access matters in this app because sessions may later involve video.
    audit_repository.create(user["id"], session["id"], f"{action}_denied")
    raise HTTPException(status_code=403, detail="not allowed to access this session")
