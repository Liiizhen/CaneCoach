"""
Auth controller — Epic E1 (accounts & access).

CC-1 (US1.1, Baole): trainee registration
CC-2 (US1.2, Yiyang): login / logout, JWT
CC-4 (US1.4, Yiyang): RBAC dependency used by other routers

Thin vertical slice is wired end-to-end (register/login -> service -> repository
-> PostgreSQL) so the layering is demonstrable. JWT issuing/verification is left
as a clearly-marked stub for Yiyang.
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

import os
import time

from app.services import access_control_service, auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


SUPERVISOR_INVITE_CODE = os.environ.get("SUPERVISOR_INVITE_CODE", "DONUT-COACH-2026")

# Brute-force throttle. In-process only (one backend container in this deployment);
# deliberately lenient so a user retyping a password is never locked out.
LOGIN_MAX_FAILURES = 10
LOGIN_WINDOW_SECONDS = 300
LOGIN_LOCKOUT_SECONDS = 60
_login_failures: dict[str, list[float]] = {}


def _throttle_key(email: str) -> str:
    return email.strip().lower()


def _recent_failures(key: str) -> list[float]:
    cutoff = time.monotonic() - LOGIN_WINDOW_SECONDS
    recent = [t for t in _login_failures.get(key, []) if t > cutoff]
    if recent:
        _login_failures[key] = recent
    else:
        _login_failures.pop(key, None)
    return recent


class RegisterRequest(BaseModel):
    full_name: str | None = None
    email: str  # TODO (Yiyang): validate format (pydantic EmailStr + email-validator)
    password: str
    role: str = "trainee"  # trainee | supervisor (admin is never self-service)
    invite_code: str | None = None


class LoginRequest(BaseModel):
    email: str
    password: str


@router.post("/register", status_code=201)
def register(body: RegisterRequest):
    if body.role not in ("trainee", "supervisor"):
        raise HTTPException(status_code=400, detail="role must be trainee or supervisor")
    if body.role == "supervisor" and body.invite_code != SUPERVISOR_INVITE_CODE:
        # Supervisors see linked trainees' videos; that power needs an invite,
        # not a radio button anyone can click.
        raise HTTPException(status_code=403, detail="invalid supervisor invite code")
    try:
        return auth_service.register(body.email, body.password, body.role, body.full_name)
    except auth_service.EmailTaken:
        raise HTTPException(status_code=409, detail="account already exists")


@router.post("/login")
def login(body: LoginRequest):
    key = _throttle_key(body.email)
    failures = _recent_failures(key)
    if len(failures) >= LOGIN_MAX_FAILURES and time.monotonic() - failures[-1] < LOGIN_LOCKOUT_SECONDS:
        raise HTTPException(status_code=429, detail="too many failed logins, try again in a minute")
    result = auth_service.login(body.email, body.password)
    if result is None:
        _login_failures.setdefault(key, []).append(time.monotonic())
        raise HTTPException(status_code=401, detail="invalid credentials")
    _login_failures.pop(key, None)
    return result


@router.get("/me")
def me(user: dict = Depends(access_control_service.get_current_user)):
    return access_control_service.public_user(user)


@router.post("/logout")
def logout(token: str = Depends(access_control_service.get_current_token)):
    auth_service.revoke_token(token)
    return {"status": "logged_out"}
