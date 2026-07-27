"""RBAC integration tests - run against the docker-compose stack.

    docker compose up -d
    pytest backend/tests/test_rbac.py

Each test registers throw-away accounts (uuid emails) so reruns never collide;
sessions created here are deleted again at the end of the module.
"""
import os
import uuid

import pytest
import requests

BASE = os.environ.get("DONUT_API", "http://localhost:8080/api")
INVITE = os.environ.get("SUPERVISOR_INVITE_CODE", "DONUT-COACH-2026")

_created_sessions = []  # (id, token) for teardown


def _register(role="trainee", invite_code=None):
    email = f"test-{uuid.uuid4().hex[:10]}@rbac.test"
    body = {"full_name": "RBAC Test", "email": email, "password": "pass1234", "role": role}
    if invite_code is not None:
        body["invite_code"] = invite_code
    r = requests.post(f"{BASE}/auth/register", json=body)
    return r, email


def _login(email, password="pass1234"):
    r = requests.post(f"{BASE}/auth/login", json={"email": email, "password": password})
    return r.json()["token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def trainee_a():
    r, email = _register()
    assert r.status_code == 201
    return _login(email)


@pytest.fixture(scope="module")
def trainee_b():
    r, email = _register()
    assert r.status_code == 201
    return _login(email)


@pytest.fixture(scope="module")
def unlinked_supervisor():
    r, email = _register(role="supervisor", invite_code=INVITE)
    assert r.status_code == 201
    return _login(email)


@pytest.fixture(scope="module")
def session_of_a(trainee_a):
    r = requests.post(f"{BASE}/sessions", json={"task_type": "sweep"}, headers=_auth(trainee_a))
    assert r.status_code == 201
    sid = r.json()["id"]
    _created_sessions.append((sid, trainee_a))
    return sid


# ---------- registration gates ----------

def test_admin_cannot_self_register():
    r, _ = _register(role="admin")
    assert r.status_code == 400


def test_supervisor_needs_invite_code():
    r, _ = _register(role="supervisor")
    assert r.status_code == 403
    r, _ = _register(role="supervisor", invite_code="wrong-code")
    assert r.status_code == 403


def test_login_rejects_wrong_password(trainee_a):
    r, email = _register()
    assert r.status_code == 201
    bad = requests.post(f"{BASE}/auth/login", json={"email": email, "password": "wrong"})
    assert bad.status_code == 401


# ---------- session isolation ----------

def test_other_trainee_cannot_read_session(trainee_b, session_of_a):
    r = requests.get(f"{BASE}/sessions/{session_of_a}", headers=_auth(trainee_b))
    assert r.status_code == 403


def test_other_trainee_cannot_read_events(trainee_b, session_of_a):
    r = requests.get(f"{BASE}/sessions/{session_of_a}/events", headers=_auth(trainee_b))
    assert r.status_code == 403


def test_other_trainee_cannot_delete_session(trainee_b, session_of_a):
    r = requests.delete(f"{BASE}/sessions/{session_of_a}", headers=_auth(trainee_b))
    assert r.status_code == 403


def test_unlinked_supervisor_cannot_read_session(unlinked_supervisor, session_of_a):
    r = requests.get(f"{BASE}/sessions/{session_of_a}", headers=_auth(unlinked_supervisor))
    assert r.status_code == 403


def test_unlinked_supervisor_sees_empty_list(unlinked_supervisor):
    r = requests.get(f"{BASE}/sessions", headers=_auth(unlinked_supervisor))
    assert r.status_code == 200
    assert r.json() == []


# ---------- annotation and event write permissions ----------

def test_trainee_cannot_write_annotation(trainee_a, session_of_a):
    r = requests.post(f"{BASE}/sessions/{session_of_a}/annotations",
                      json={"t_ms": 1000, "kind": "info", "text": "hack"},
                      headers=_auth(trainee_a))
    assert r.status_code == 403


def test_owner_reads_own_session(trainee_a, session_of_a):
    r = requests.get(f"{BASE}/sessions/{session_of_a}", headers=_auth(trainee_a))
    assert r.status_code == 200
    assert r.json()["id"] == session_of_a


def test_video_requires_valid_token(session_of_a):
    r = requests.get(f"{BASE}/videos/{session_of_a}", params={"token": "garbage"})
    assert r.status_code == 404


def teardown_module():
    for sid, token in _created_sessions:
        requests.delete(f"{BASE}/sessions/{sid}", headers=_auth(token))
