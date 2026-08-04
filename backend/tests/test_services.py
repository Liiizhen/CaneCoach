"""Unit tests for the service layer — repositories are stubbed, no database.

    pytest backend/tests/test_services.py

The services hold the security-relevant business logic (password verification,
token lifecycle, the session privacy rule), so each rule is exercised with both
its happy path and the failure it is supposed to produce.
"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from fastapi import HTTPException

from app.services import access_control_service, auth_service, session_service


TRAINEE = {"id": 1, "email": "t@x.com", "role": "trainee", "full_name": "T", "password_hash": "x"}
SUPERVISOR = {"id": 2, "email": "s@x.com", "role": "supervisor", "full_name": "S", "password_hash": "x"}
ADMIN = {"id": 3, "email": "a@x.com", "role": "admin", "full_name": "A", "password_hash": "x"}


@pytest.fixture
def audit(monkeypatch):
    """Capture audit writes instead of hitting the database."""
    rows = []
    monkeypatch.setattr(access_control_service.audit_repository, "create",
                        lambda uid, sid, action: rows.append((uid, sid, action)))
    return rows


# ------------------------------------------------------------ passwords

class TestPasswordVerification:
    def test_bcrypt_round_trip(self):
        h = auth_service._hash("correct horse")
        assert auth_service._verify_password("correct horse", h)
        assert not auth_service._verify_password("wrong", h)

    def test_legacy_sha256_account_still_logs_in(self):
        legacy = auth_service._legacy_sha256("password")
        assert auth_service._verify_password("password", legacy)

    def test_wrong_password_on_legacy_account_is_false_not_error(self):
        # Regression: passlib cannot parse a bare SHA-256 hash and raised
        # UnknownHashError, turning a failed login into an HTTP 500.
        legacy = auth_service._legacy_sha256("password")
        assert auth_service._verify_password("WRONG", legacy) is False

    def test_hashes_are_salted(self):
        assert auth_service._hash("same") != auth_service._hash("same")


# ---------------------------------------------------------------- tokens

class TestTokens:
    def test_issue_and_decode_round_trip(self):
        token = auth_service._issue_token(TRAINEE)
        payload = auth_service.decode_token(token)
        assert payload["sub"] == "1" and payload["role"] == "trainee"

    def test_tampered_token_is_rejected(self):
        token = auth_service._issue_token(TRAINEE)
        assert auth_service.decode_token(token[:-4] + "AAAA") is None

    def test_garbage_token_is_rejected(self):
        assert auth_service.decode_token("not-a-jwt") is None

    def test_revoked_token_stops_decoding(self):
        token = auth_service._issue_token(TRAINEE)
        assert auth_service.revoke_token(token) is True
        assert auth_service.decode_token(token) is None

    def test_revoking_one_token_leaves_others_valid(self):
        a, b = auth_service._issue_token(TRAINEE), auth_service._issue_token(TRAINEE)
        auth_service.revoke_token(a)
        assert auth_service.decode_token(b) is not None

    def test_expired_token_is_rejected(self, monkeypatch):
        monkeypatch.setattr(auth_service, "JWT_EXPIRE_MINUTES", -1)
        assert auth_service.decode_token(auth_service._issue_token(TRAINEE)) is None


# ------------------------------------------------------ register / login

class TestRegisterLogin:
    def test_email_is_normalised_on_register(self, monkeypatch):
        seen = {}
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: None)
        monkeypatch.setattr(auth_service.user_repository, "create",
                            lambda e, h, r, n: seen.setdefault("email", e) and None or dict(TRAINEE, email=e))
        auth_service.register("  Bob@Example.COM ", "pw", "trainee", "Bob")
        assert seen["email"] == "bob@example.com"

    def test_duplicate_email_raises(self, monkeypatch):
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: TRAINEE)
        with pytest.raises(auth_service.EmailTaken):
            auth_service.register("t@x.com", "pw", "trainee")

    def test_unknown_role_falls_back_to_trainee(self, monkeypatch):
        created = {}
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: None)
        monkeypatch.setattr(auth_service.user_repository, "create",
                            lambda e, h, r, n: created.setdefault("role", r) and None or dict(TRAINEE, role=r))
        auth_service.register("x@x.com", "pw", "superuser")
        assert created["role"] == "trainee"

    def test_login_is_case_insensitive(self, monkeypatch):
        stored = dict(TRAINEE, password_hash=auth_service._hash("pw"))
        looked_up = {}
        monkeypatch.setattr(auth_service.user_repository, "get_by_email",
                            lambda e: looked_up.setdefault("email", e) and None or stored)
        assert auth_service.login("T@X.com", "pw") is not None
        assert looked_up["email"] == "t@x.com"

    def test_login_rejects_unknown_user_and_bad_password(self, monkeypatch):
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: None)
        assert auth_service.login("nobody@x.com", "pw") is None
        stored = dict(TRAINEE, password_hash=auth_service._hash("pw"))
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: stored)
        assert auth_service.login("t@x.com", "WRONG") is None

    def test_login_never_returns_the_password_hash(self, monkeypatch):
        stored = dict(TRAINEE, password_hash=auth_service._hash("pw"))
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: stored)
        result = auth_service.login("t@x.com", "pw")
        assert "password_hash" not in result["user"]

    def test_legacy_account_is_upgraded_to_bcrypt_on_login(self, monkeypatch):
        stored = dict(TRAINEE, password_hash=auth_service._legacy_sha256("pw"))
        upgraded = {}
        monkeypatch.setattr(auth_service.user_repository, "get_by_email", lambda e: stored)
        monkeypatch.setattr(auth_service.user_repository, "update_password_hash",
                            lambda uid, h: upgraded.update(id=uid, hash=h))
        auth_service.login("t@x.com", "pw")
        assert upgraded["id"] == 1 and upgraded["hash"].startswith("$2")


# ------------------------------------------------------ session privacy

class TestSessionAccess:
    def _link(self, monkeypatch, trainees):
        monkeypatch.setattr(access_control_service.user_repository,
                            "list_linked_trainees", lambda sid: trainees)

    def test_trainee_reaches_only_their_own_session(self):
        assert access_control_service.can_access_session(TRAINEE, {"id": 9, "owner_id": 1})
        assert not access_control_service.can_access_session(TRAINEE, {"id": 9, "owner_id": 99})

    def test_supervisor_reaches_linked_trainees_only(self, monkeypatch):
        self._link(monkeypatch, [{"id": 1}])
        assert access_control_service.can_access_session(SUPERVISOR, {"id": 9, "owner_id": 1})
        assert not access_control_service.can_access_session(SUPERVISOR, {"id": 9, "owner_id": 42})

    def test_admin_reaches_everything(self):
        assert access_control_service.can_access_session(ADMIN, {"id": 9, "owner_id": 42})

    def test_denied_access_raises_403_and_is_audited(self, monkeypatch, audit):
        self._link(monkeypatch, [])
        with pytest.raises(HTTPException) as e:
            access_control_service.require_session_access(SUPERVISOR, {"id": 9, "owner_id": 42}, "watch")
        assert e.value.status_code == 403
        assert audit == [(2, 9, "watch_denied")]

    def test_supervisor_reads_are_audited(self, monkeypatch, audit):
        self._link(monkeypatch, [{"id": 1}])
        access_control_service.require_session_access(SUPERVISOR, {"id": 9, "owner_id": 1}, "review")
        assert audit == [(2, 9, "review")]

    def test_trainee_reads_are_not_audited(self, audit):
        access_control_service.require_session_access(TRAINEE, {"id": 9, "owner_id": 1})
        assert audit == []

    def test_require_role_rejects_wrong_role_with_audit(self, audit):
        dependency = access_control_service.require_role("supervisor")
        with pytest.raises(HTTPException) as e:
            dependency(user=TRAINEE)
        assert e.value.status_code == 403
        assert audit == [(1, None, "role_denied")]

    def test_require_role_accepts_allowed_role(self, audit):
        assert access_control_service.require_role("trainee", "admin")(user=TRAINEE) == TRAINEE
        assert audit == []

    def test_public_user_strips_internal_fields(self):
        assert access_control_service.public_user(TRAINEE) == {
            "id": 1, "full_name": "T", "email": "t@x.com", "role": "trainee"}


# ---------------------------------------------------- session lifecycle

class TestSessionService:
    def test_supervisor_and_trainee_get_different_listings(self, monkeypatch):
        calls = []
        monkeypatch.setattr(session_service.session_repository, "list_for_supervisor",
                            lambda uid: calls.append(("supervisor", uid)) or [])
        monkeypatch.setattr(session_service.session_repository, "list_by_owner",
                            lambda uid: calls.append(("owner", uid)) or [])
        session_service.list_sessions_for_user(SUPERVISOR)
        session_service.list_sessions_for_user(TRAINEE)
        assert calls == [("supervisor", 2), ("owner", 1)]

    def test_start_stream_on_missing_session_returns_none(self, monkeypatch):
        monkeypatch.setattr(session_service.session_repository, "get", lambda sid: None)
        assert session_service.start_stream(404) is None

    def test_start_stream_reports_streaming(self, monkeypatch):
        monkeypatch.setattr(session_service.session_repository, "get",
                            lambda sid: {"id": sid, "owner_id": 1})
        assert session_service.start_stream(7)["status"] == "streaming"
