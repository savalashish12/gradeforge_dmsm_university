"""Phase 15A gate: password reset flow (forgot + reset + token lifecycle)."""
import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.api.auth import _hash_token
from app.core.auth import hash_password, verify_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import Institution, PasswordResetToken, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _cleanup(inst_ids, user_ids=None, token_ids=None):
    db = SessionLocal()
    try:
        if token_ids:
            db.query(PasswordResetToken).filter(PasswordResetToken.id.in_(token_ids)).delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_(inst_ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _make_institution_and_user(email: str, password: str = "password123") -> tuple[str, str]:
    db = SessionLocal()
    try:
        inst = Institution(name=f"I-{SUFFIX}")
        db.add(inst)
        db.flush()
        user = User(
            institution_id=inst.id,
            name="Test User",
            email=email,
            password_hash=hash_password(password),
            role="student",
        )
        db.add(user)
        db.commit()
        return inst.id, user.id
    finally:
        db.close()


def _add_reset_token(inst_id: str, user_id: str, raw_token: str, expires_in_hours: int = 1, used: bool = False) -> str:
    db = SessionLocal()
    try:
        rt = PasswordResetToken(
            institution_id=inst_id,
            user_id=user_id,
            token_hash=_hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=expires_in_hours),
            used_at=datetime.now(timezone.utc) if used else None,
        )
        db.add(rt)
        db.commit()
        return rt.id
    finally:
        db.close()


def test_hash_token():
    token = "test-token-123"
    assert _hash_token(token) == hashlib.sha256(token.encode()).hexdigest()
    assert len(_hash_token(token)) == 64


def test_password_reset_token_model():
    inst_id, user_id = _make_institution_and_user(f"model-{SUFFIX}@mail.com")
    token_id = _add_reset_token(inst_id, user_id, "model-raw-token")
    try:
        db = SessionLocal()
        try:
            saved = db.get(PasswordResetToken, token_id)
            assert saved is not None
            assert saved.token_hash == _hash_token("model-raw-token")
            assert saved.used_at is None
            assert saved.institution_id == inst_id
            assert saved.user_id == user_id
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], [token_id])


def test_forgot_password_endpoint():
    inst_id, user_id = _make_institution_and_user(f"forgot-{SUFFIX}@mail.com")
    try:
        resp = client.post("/auth/forgot-password", json={"email": f"forgot-{SUFFIX}@mail.com"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["ok"] is True
        assert "dev_token" in data
        db = SessionLocal()
        try:
            token = db.query(PasswordResetToken).filter_by(user_id=user_id).first()
            assert token is not None
            assert token.token_hash == _hash_token(data["dev_token"])
            assert token.used_at is None
        finally:
            db.close()
        token_ids = [token.id]
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_forgot_password_nonexistent_user():
    resp = client.post("/auth/forgot-password", json={"email": f"ghost-{SUFFIX}@mail.com"})
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


def test_forgot_password_invalidates_old_tokens():
    inst_id, user_id = _make_institution_and_user(f"invalidate-{SUFFIX}@mail.com")
    try:
        r1 = client.post("/auth/forgot-password", json={"email": f"invalidate-{SUFFIX}@mail.com"})
        r2 = client.post("/auth/forgot-password", json={"email": f"invalidate-{SUFFIX}@mail.com"})
        t1, t2 = r1.json()["dev_token"], r2.json()["dev_token"]
        assert t1 != t2

        db = SessionLocal()
        try:
            old = db.query(PasswordResetToken).filter_by(user_id=user_id).all()
            assert len(old) == 2
            by_hash = {rt.token_hash: rt for rt in old}
            assert by_hash[_hash_token(t1)].used_at is not None
            assert by_hash[_hash_token(t2)].used_at is None
            token_ids = [rt.id for rt in old]
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_reset_password_endpoint():
    inst_id, user_id = _make_institution_and_user(f"reset-{SUFFIX}@mail.com", password="oldpassword")
    token_id = _add_reset_token(inst_id, user_id, "valid-reset-token")
    try:
        resp = client.post("/auth/reset-password", json={"token": "valid-reset-token", "new_password": "newpassword123"})
        assert resp.status_code == 200
        assert resp.json()["ok"] is True

        db = SessionLocal()
        try:
            user = db.get(User, user_id)
            assert verify_password("newpassword123", user.password_hash)
            assert not verify_password("oldpassword", user.password_hash)
            rt = db.get(PasswordResetToken, token_id)
            assert rt.used_at is not None
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], [token_id])


def test_reset_password_invalid_token():
    resp = client.post("/auth/reset-password", json={"token": "no-such-token", "new_password": "newpassword123"})
    assert resp.status_code == 400
    assert "Invalid or expired" in resp.json()["detail"]


def test_reset_password_expired_token():
    inst_id, user_id = _make_institution_and_user(f"expired-{SUFFIX}@mail.com")
    token_id = _add_reset_token(inst_id, user_id, "expired-token", expires_in_hours=-1)
    try:
        resp = client.post("/auth/reset-password", json={"token": "expired-token", "new_password": "newpassword123"})
        assert resp.status_code == 400
        assert "Invalid or expired" in resp.json()["detail"]
    finally:
        _cleanup([inst_id], [user_id], [token_id])


def test_reset_password_already_used_token():
    inst_id, user_id = _make_institution_and_user(f"used-{SUFFIX}@mail.com")
    token_id = _add_reset_token(inst_id, user_id, "used-token", used=True)
    try:
        resp = client.post("/auth/reset-password", json={"token": "used-token", "new_password": "newpassword123"})
        assert resp.status_code == 400
        assert "Invalid or expired" in resp.json()["detail"]
    finally:
        _cleanup([inst_id], [user_id], [token_id])


def test_reset_password_short_password():
    inst_id, user_id = _make_institution_and_user(f"short-{SUFFIX}@mail.com")
    token_id = _add_reset_token(inst_id, user_id, "short-token")
    try:
        resp = client.post("/auth/reset-password", json={"token": "short-token", "new_password": "123"})
        assert resp.status_code == 400
        assert "at least 8 characters" in resp.json()["detail"]
    finally:
        _cleanup([inst_id], [user_id], [token_id])


def test_reset_password_login_after_reset():
    inst_id, user_id = _make_institution_and_user(f"loginafter-{SUFFIX}@mail.com", password="oldpassword")
    token_id = _add_reset_token(inst_id, user_id, "login-after-token")
    try:
        resp = client.post("/auth/reset-password", json={"token": "login-after-token", "new_password": "newpassword123"})
        assert resp.status_code == 200

        ok = client.post("/auth/login", json={"email": f"loginafter-{SUFFIX}@mail.com", "password": "newpassword123"})
        assert ok.status_code == 200
        assert "access_token" in ok.json()

        bad = client.post("/auth/login", json={"email": f"loginafter-{SUFFIX}@mail.com", "password": "oldpassword"})
        assert bad.status_code == 401
    finally:
        _cleanup([inst_id], [user_id], [token_id])