"""Auth business logic for Sprint 1 accounts, password hashing, and JWTs."""
from datetime import datetime, timedelta, timezone
import hashlib
import logging
import os
import uuid

import jwt
from passlib.context import CryptContext
from passlib.exc import UnknownHashError

from app.repositories import user_repository

ROLES = {"trainee", "supervisor", "admin"}
DEV_JWT_SECRET = "dev-only-change-me-at-least-32-bytes"
JWT_SECRET = os.environ.get("JWT_SECRET", DEV_JWT_SECRET)
if JWT_SECRET == DEV_JWT_SECRET:
    logging.getLogger(__name__).warning(
        "JWT_SECRET is the public dev default - set JWT_SECRET before any real deployment"
    )
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(os.environ.get("JWT_EXPIRE_MINUTES", "120"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# In-memory is fine for Sprint 1 demos. In production this blocklist would live in
# Redis/Postgres, otherwise a backend restart forgets logged-out tokens.
_revoked_jtis: set[str] = set()


class EmailTaken(Exception):
    pass


def _legacy_sha256(password: str) -> str:
    # Older seed accounts used plain SHA-256. Keep this only so existing local DBs
    # do not need to be wiped during the sprint.
    return hashlib.sha256(password.encode()).hexdigest()


def _hash(password: str) -> str:
    return pwd_context.hash(password)


def _verify_password(password: str, stored_hash: str) -> bool:
    # First accept the old demo hash, then the real bcrypt path for new users.
    if stored_hash == _legacy_sha256(password):
        return True
    try:
        return pwd_context.verify(password, stored_hash)
    except UnknownHashError:
        # Wrong password against a not-yet-migrated legacy account: passlib cannot
        # parse the SHA-256 hash, and that is a failed login, not a server error.
        return False


def _is_legacy_hash(password: str, stored_hash: str) -> bool:
    return stored_hash == _legacy_sha256(password)


def _issue_token(user: dict) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        # sub is the user id; role is copied in so dependencies do not need an
        # extra DB lookup just to reject the obviously wrong role.
        "sub": str(user["id"]),
        "role": user["role"],
        # jti lets logout revoke this one token without touching other sessions.
        "jti": str(uuid.uuid4()),
        "iat": now,
        "exp": now + timedelta(minutes=JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def _public_user(user: dict) -> dict:
    # Keep password_hash and other internal fields out of every API response.
    return {
        "id": user["id"],
        "full_name": user.get("full_name"),
        "email": user["email"],
        "role": user["role"],
    }


def register(email: str, password: str, role: str, full_name: str | None = None) -> dict:
    if role not in ROLES:
        role = "trainee"
    # Stored lowercased so supervisor linking (which lowercases) always matches.
    email = email.strip().lower()
    if user_repository.get_by_email(email):
        raise EmailTaken()
    user = user_repository.create(email, _hash(password), role, full_name)
    return _public_user(user)


def login(email: str, password: str):
    user = user_repository.get_by_email(email.strip().lower())
    if user is None or not _verify_password(password, user["password_hash"]):
        return None
    if _is_legacy_hash(password, user["password_hash"]):
        # Nice little migration: the first successful login upgrades old seed
        # accounts to bcrypt automatically.
        user_repository.update_password_hash(user["id"], _hash(password))
    return {
        "token": _issue_token(user),
        "user": _public_user(user),
    }


def decode_token(token: str) -> dict | None:
    # Controllers treat None as "not logged in"; no JWT details leak to callers.
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None
    if payload.get("jti") in _revoked_jtis:
        return None
    return payload


def revoke_token(token: str) -> bool:
    payload = decode_token(token)
    if payload is None:
        return False
    _revoked_jtis.add(payload["jti"])
    return True
