"""Phase 15B gate: email verification flow (send + verify + token lifecycle)."""
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.api.auth import _hash_token
from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import EmailVerificationToken, Institution, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _make_user(email: str, verified: bool = False) -> tuple[str, str, str]:
    """Returns (institution_id, user_id, access_token)."""
    db = SessionLocal()
    try:
        inst = Institution(name=f"I-{SUFFIX}")
        db.add(inst)
        db.flush()
        user = User(
            institution_id=inst.id,
            name="Verify User",
            email=email,
            password_hash=hash_password("password123"),
            role="student",
            email_verified_at=datetime.now(timezone.utc) if verified else None,
        )
        db.add(user)
        db.commit()
        inst_id, user_id = inst.id, user.id
    finally:
        db.close()
    token = client.post("/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]
    return inst_id, user_id, token


def _cleanup(inst_ids, user_ids=None, token_ids=None):
    db = SessionLocal()
    try:
        if token_ids:
            db.query(EmailVerificationToken).filter(EmailVerificationToken.id.in_(token_ids)).delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_(inst_ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_send_verification_returns_dev_token():
    inst_id, user_id, token = _make_user(f"verify-{SUFFIX}@mail.com")
    try:
        r = client.post("/auth/send-verification", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["ok"] is True
        assert "dev_token" in data
        db = SessionLocal()
        try:
            row = db.query(EmailVerificationToken).filter_by(user_id=user_id).first()
            assert row is not None
            assert row.token_hash == _hash_token(data["dev_token"])
            assert row.used_at is None
            token_ids = [row.id]
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_send_verification_invalidates_old_tokens():
    inst_id, user_id, token = _make_user(f"reverify-{SUFFIX}@mail.com")
    try:
        t1 = client.post("/auth/send-verification", headers={"Authorization": f"Bearer {token}"}).json()["dev_token"]
        t2 = client.post("/auth/send-verification", headers={"Authorization": f"Bearer {token}"}).json()["dev_token"]
        assert t1 != t2
        db = SessionLocal()
        try:
            rows = db.query(EmailVerificationToken).filter_by(user_id=user_id).all()
            assert len(rows) == 2
            by_hash = {r.token_hash: r for r in rows}
            assert by_hash[_hash_token(t1)].used_at is not None
            assert by_hash[_hash_token(t2)].used_at is None
            token_ids = [r.id for r in rows]
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_send_verification_already_verified():
    inst_id, user_id, token = _make_user(f"already-{SUFFIX}@mail.com", verified=True)
    try:
        r = client.post("/auth/send-verification", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        assert r.json() == {"ok": True, "already_verified": True}
    finally:
        _cleanup([inst_id], [user_id])


def test_send_verification_requires_auth():
    r = client.post("/auth/send-verification")
    assert r.status_code in (401, 403)


def test_verify_email_valid_token():
    inst_id, user_id, token = _make_user(f"confirm-{SUFFIX}@mail.com")
    try:
        dev = client.post("/auth/send-verification", headers={"Authorization": f"Bearer {token}"}).json()["dev_token"]
        r = client.get(f"/auth/verify-email/{dev}")
        assert r.status_code == 200, r.text
        assert r.json()["ok"] is True

        me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
        assert me["email_verified"] is True

        db = SessionLocal()
        try:
            rows = db.query(EmailVerificationToken).filter_by(user_id=user_id).all()
            assert all(x.used_at is not None for x in rows)
            token_ids = [x.id for x in rows]
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_verify_email_invalid_token():
    r = client.get("/auth/verify-email/no-such-token")
    assert r.status_code == 400
    assert "Invalid or expired" in r.json()["detail"]


def test_verify_email_expired_token():
    inst_id, user_id, token = _make_user(f"expired-{SUFFIX}@mail.com")
    try:
        db = SessionLocal()
        try:
            row = EmailVerificationToken(
                institution_id=inst_id,
                user_id=user_id,
                token_hash=_hash_token("expired-verify"),
                expires_at=datetime.now(timezone.utc) - timedelta(hours=1),
            )
            db.add(row)
            db.commit()
            token_ids = [row.id]
        finally:
            db.close()
        r = client.get("/auth/verify-email/expired-verify")
        assert r.status_code == 400
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_verify_email_reuse_fails():
    inst_id, user_id, token = _make_user(f"reuse-{SUFFIX}@mail.com")
    try:
        dev = client.post("/auth/send-verification", headers={"Authorization": f"Bearer {token}"}).json()["dev_token"]
        assert client.get(f"/auth/verify-email/{dev}").status_code == 200
        r = client.get(f"/auth/verify-email/{dev}")
        assert r.status_code == 400
        db = SessionLocal()
        try:
            rows = db.query(EmailVerificationToken).filter_by(user_id=user_id).all()
            token_ids = [x.id for x in rows]
        finally:
            db.close()
    finally:
        _cleanup([inst_id], [user_id], token_ids if "token_ids" in dir() else None)


def test_me_reports_unverified_by_default():
    inst_id, user_id, token = _make_user(f"fresh-{SUFFIX}@mail.com")
    try:
        me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
        assert me["email_verified"] is False
        assert me["onboarded_at"] is None
    finally:
        _cleanup([inst_id], [user_id])
