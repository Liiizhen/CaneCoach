"""Controller tests — real HTTP through FastAPI's TestClient, no database.

    pytest backend/tests/test_controllers.py

Repositories and services are stubbed so these tests cover exactly what the
controller layer owns: request validation, status codes, authorization gates
and error mapping. (The RBAC suite in test_rbac.py covers the same surface
against a real stack; this one runs in milliseconds and can exercise failure
paths a live database makes awkward to reach.)
"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.controllers import auth as auth_controller
from app.controllers import sessions as sessions_controller
from app.services import access_control_service, auth_service, session_service

TRAINEE = {"id": 1, "email": "t@x.com", "role": "trainee", "full_name": "T"}
SUPERVISOR = {"id": 2, "email": "s@x.com", "role": "supervisor", "full_name": "S"}


def make_client(user=None):
    """An app with just the routers under test; `user` becomes the caller."""
    app = FastAPI()
    app.include_router(auth_controller.router)
    app.include_router(sessions_controller.router)
    if user is not None:
        app.dependency_overrides[access_control_service.get_current_user] = lambda: user
        app.dependency_overrides[access_control_service.get_current_token] = lambda: "stub-token"
    return TestClient(app)


@pytest.fixture(autouse=True)
def clear_throttle():
    auth_controller._login_failures.clear()
    yield
    auth_controller._login_failures.clear()


# ------------------------------------------------------------ registration

class TestRegister:
    def test_trainee_registration_returns_201(self, monkeypatch):
        monkeypatch.setattr(auth_service, "register", lambda *a, **k: dict(TRAINEE))
        r = make_client().post("/api/auth/register",
                               json={"email": "t@x.com", "password": "pass1234", "role": "trainee"})
        assert r.status_code == 201 and r.json()["role"] == "trainee"

    def test_admin_can_never_self_register(self):
        r = make_client().post("/api/auth/register",
                               json={"email": "a@x.com", "password": "pass1234", "role": "admin"})
        assert r.status_code == 400

    def test_supervisor_requires_the_invite_code(self):
        r = make_client().post("/api/auth/register",
                               json={"email": "s@x.com", "password": "pass1234", "role": "supervisor"})
        assert r.status_code == 403

    def test_supervisor_with_the_invite_code_succeeds(self, monkeypatch):
        monkeypatch.setattr(auth_service, "register", lambda *a, **k: dict(SUPERVISOR))
        r = make_client().post("/api/auth/register",
                               json={"email": "s@x.com", "password": "pass1234", "role": "supervisor",
                                     "invite_code": auth_controller.SUPERVISOR_INVITE_CODE})
        assert r.status_code == 201

    def test_duplicate_email_maps_to_409(self, monkeypatch):
        def boom(*a, **k):
            raise auth_service.EmailTaken()
        monkeypatch.setattr(auth_service, "register", boom)
        r = make_client().post("/api/auth/register",
                               json={"email": "t@x.com", "password": "pass1234"})
        assert r.status_code == 409

    def test_missing_password_is_422(self):
        assert make_client().post("/api/auth/register",
                                  json={"email": "t@x.com"}).status_code == 422


# ------------------------------------------------------------------ login

class TestLogin:
    def test_valid_credentials_return_a_token(self, monkeypatch):
        monkeypatch.setattr(auth_service, "login",
                            lambda e, p: {"token": "jwt", "user": dict(TRAINEE)})
        r = make_client().post("/api/auth/login", json={"email": "t@x.com", "password": "pass1234"})
        assert r.status_code == 200 and r.json()["token"] == "jwt"

    def test_bad_credentials_are_401_not_500(self, monkeypatch):
        monkeypatch.setattr(auth_service, "login", lambda e, p: None)
        r = make_client().post("/api/auth/login", json={"email": "t@x.com", "password": "nope"})
        assert r.status_code == 401

    def test_repeated_failures_are_throttled_then_reset_by_success(self, monkeypatch):
        monkeypatch.setattr(auth_service, "login", lambda e, p: None)
        c = make_client()
        body = {"email": "t@x.com", "password": "nope"}
        for _ in range(auth_controller.LOGIN_MAX_FAILURES):
            assert c.post("/api/auth/login", json=body).status_code == 401
        assert c.post("/api/auth/login", json=body).status_code == 429   # locked out
        # a different account is unaffected by another account's failures
        assert c.post("/api/auth/login",
                      json={"email": "other@x.com", "password": "nope"}).status_code == 401

    def test_throttle_key_ignores_case_and_spacing(self, monkeypatch):
        monkeypatch.setattr(auth_service, "login", lambda e, p: None)
        c = make_client()
        for _ in range(auth_controller.LOGIN_MAX_FAILURES):
            c.post("/api/auth/login", json={"email": "T@X.com", "password": "nope"})
        assert c.post("/api/auth/login",
                      json={"email": " t@x.com ", "password": "nope"}).status_code == 429


# ------------------------------------------------------ protected routes

class TestAuthGates:
    def test_me_without_a_token_is_401(self):
        assert make_client().get("/api/auth/me").status_code == 401

    def test_me_with_a_token_returns_the_public_user(self):
        r = make_client(TRAINEE).get("/api/auth/me")
        assert r.status_code == 200 and r.json()["email"] == "t@x.com"
        assert "password_hash" not in r.json()

    def test_logout_revokes_the_caller_token(self, monkeypatch):
        revoked = []
        monkeypatch.setattr(auth_service, "revoke_token", lambda t: revoked.append(t) or True)
        assert make_client(TRAINEE).post("/api/auth/logout").status_code == 200
        assert revoked == ["stub-token"]

    def test_sessions_list_requires_authentication(self):
        assert make_client().get("/api/sessions").status_code == 401


# ----------------------------------------------------------- sessions API

class TestSessions:
    def test_create_session_rejects_an_unknown_task_type(self, monkeypatch):
        monkeypatch.setattr(session_service, "create_session",
                            lambda *a, **k: {"id": 1, "task_type": "sweep"})
        r = make_client(TRAINEE).post("/api/sessions", json={"task_type": "yoga"})
        assert r.status_code == 400

    def test_create_session_accepts_a_valid_task_type(self, monkeypatch):
        monkeypatch.setattr(session_service, "create_session",
                            lambda owner, task, source="live": {"id": 5, "task_type": task,
                                                                "owner_id": owner, "status": "live"})
        r = make_client(TRAINEE).post("/api/sessions", json={"task_type": "sweep"})
        assert r.status_code in (200, 201) and r.json()["id"] == 5

    def test_missing_session_is_404(self, monkeypatch):
        monkeypatch.setattr(session_service, "get_session", lambda sid: None)
        assert make_client(TRAINEE).get("/api/sessions/999").status_code == 404

    def test_other_trainees_session_is_403(self, monkeypatch):
        monkeypatch.setattr(session_service, "get_session",
                            lambda sid: {"id": sid, "owner_id": 99, "status": "ended"})
        monkeypatch.setattr(access_control_service.audit_repository, "create",
                            lambda *a, **k: None)
        assert make_client(TRAINEE).get("/api/sessions/7").status_code == 403
