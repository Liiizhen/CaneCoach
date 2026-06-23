"""
Auth controller — Epic E1 (accounts & access).

CC-1 (US1.1, Baole): trainee registration
CC-2 (US1.2, Yiyang): login / logout, JWT
CC-4 (US1.4, Yiyang): RBAC dependency used by other routers

Thin vertical slice is wired end-to-end (register/login -> service -> repository
-> PostgreSQL) so the layering is demonstrable. JWT issuing/verification is left
as a clearly-marked stub for Yiyang.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: str  # TODO (Yiyang): validate format (pydantic EmailStr + email-validator)
    password: str
    role: str = "trainee"  # trainee | supervisor | admin


class LoginRequest(BaseModel):
    email: str
    password: str


@router.post("/register", status_code=201)
def register(body: RegisterRequest):
    try:
        return auth_service.register(body.email, body.password, body.role)
    except auth_service.EmailTaken:
        raise HTTPException(status_code=409, detail="account already exists")


@router.post("/login")
def login(body: LoginRequest):
    result = auth_service.login(body.email, body.password)
    if result is None:
        raise HTTPException(status_code=401, detail="invalid credentials")
    return result


@router.post("/logout")
def logout():
    # JWT is stateless; client drops the token. TODO (Yiyang): token blocklist
    # if revocation is needed.
    return {"status": "logged_out"}
