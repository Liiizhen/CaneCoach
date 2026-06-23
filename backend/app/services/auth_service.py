"""
Auth business logic. Password hashing + JWT are placeholders — replace before
release (CC-2/CC-4, Yiyang).
"""
import hashlib

from app.repositories import user_repository

ROLES = {"trainee", "supervisor", "admin"}


class EmailTaken(Exception):
    pass


def _hash(password: str) -> str:
    # TODO (Yiyang): replace SHA-256 with bcrypt/argon2 (passlib).
    return hashlib.sha256(password.encode()).hexdigest()


def _issue_token(user: dict) -> str:
    # TODO (Yiyang, CC-2): real signed JWT carrying {sub, role, exp}.
    return f"stub-token.{user['id']}.{user['role']}"


def register(email: str, password: str, role: str) -> dict:
    if role not in ROLES:
        role = "trainee"
    if user_repository.get_by_email(email):
        raise EmailTaken()
    user = user_repository.create(email, _hash(password), role)
    return {"id": user["id"], "email": user["email"], "role": user["role"]}


def login(email: str, password: str):
    user = user_repository.get_by_email(email)
    if user is None or user["password_hash"] != _hash(password):
        return None
    return {
        "token": _issue_token(user),
        "user": {"id": user["id"], "email": user["email"], "role": user["role"]},
    }
