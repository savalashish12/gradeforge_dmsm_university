"""Phase 15F gate: profile, password, 2FA, prefs, soft delete."""
import uuid

from fastapi.testclient import TestClient

from app.api.auth import _totp_code
from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import Institution, NotificationPref, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _make_user(email: str, password: str = "password123") -> tuple[str, str, str]:
    db = SessionLocal()
    try:
        inst = Institution(name=f"AC-{SUFFIX}")
        db.add(inst)
        db.flush()
        user = User(
            institution_id=inst.id,
            name="Account User",
            email=email,
            password_hash=hash_password(password),
            role="student",
        )
        db.add(user)
        db.commit()
        inst_id, user_id = inst.id, user.id
    finally:
        db.close()
    token = client.post("/auth/login", json={"email": email, "password": password}).json()["access_token"]
    return inst_id, user_id, token


def _cleanup(inst_id, user_id=None):
    db = SessionLocal()
    try:
        if user_id:
            db.query(NotificationPref).filter_by(user_id=user_id).delete()
            db.query(User).filter_by(id=user_id).delete()
        db.query(Institution).filter_by(id=inst_id).delete()
        db.commit()
    finally:
        db.close()


def test_update_display_name():
    inst_id, user_id, token = _make_user(f"nm-{SUFFIX}@mail.com")
    try:
        r = client.patch("/auth/me", json={"name": "New Name"}, headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        assert r.json()["name"] == "New Name"

        bad = client.patch("/auth/me", json={"name": "   "}, headers={"Authorization": f"Bearer {token}"})
        assert bad.status_code == 400
    finally:
        _cleanup(inst_id, user_id)


def test_update_avatar_and_clear():
    inst_id, user_id, token = _make_user(f"av-{SUFFIX}@mail.com")
    try:
        data_url = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
        r = client.patch("/auth/me", json={"avatar_url": data_url}, headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        assert r.json()["avatar_url"] == data_url

        bad = client.patch("/auth/me", json={"avatar_url": "https://evil.test/x.png"}, headers={"Authorization": f"Bearer {token}"})
        assert bad.status_code == 400

        clear = client.patch("/auth/me", json={"avatar_url": ""}, headers={"Authorization": f"Bearer {token}"})
        assert clear.status_code == 200
        assert clear.json()["avatar_url"] is None
    finally:
        _cleanup(inst_id, user_id)


def test_change_password_flow():
    inst_id, user_id, token = _make_user(f"pw-{SUFFIX}@mail.com", password="oldpass1")
    try:
        r = client.post(
            "/auth/change-password",
            json={"current_password": "oldpass1", "new_password": "newpass22"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200

        ok = client.post("/auth/login", json={"email": f"pw-{SUFFIX}@mail.com", "password": "newpass22"})
        assert ok.status_code == 200

        wrong = client.post(
            "/auth/change-password",
            json={"current_password": "nope", "new_password": "newpass22"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert wrong.status_code == 401

        short = client.post(
            "/auth/change-password",
            json={"current_password": "newpass22", "new_password": "123"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert short.status_code == 400
    finally:
        _cleanup(inst_id, user_id)


def test_twofa_full_cycle():
    inst_id, user_id, token = _make_user(f"2fa-{SUFFIX}@mail.com")
    try:
        setup = client.post("/auth/2fa/setup", headers={"Authorization": f"Bearer {token}"}).json()
        assert "secret" in setup and "otpauth_uri" in setup

        bad = client.post("/auth/2fa/verify", json={"code": "000000"}, headers={"Authorization": f"Bearer {token}"})
        assert bad.status_code == 400

        good_code = _totp_code(setup["secret"])
        ok = client.post("/auth/2fa/verify", json={"code": good_code}, headers={"Authorization": f"Bearer {token}"})
        assert ok.status_code == 200
        assert ok.json()["enabled"] is True

        # Login now challenges for 2FA.
        challenged = client.post("/auth/login", json={"email": f"2fa-{SUFFIX}@mail.com", "password": "password123"})
        assert challenged.status_code == 200
        assert challenged.json().get("requires_2fa") is True

        wrong_code = client.post(
            "/auth/login",
            json={"email": f"2fa-{SUFFIX}@mail.com", "password": "password123", "totp_code": "000000"},
        )
        assert wrong_code.status_code == 401

        with_code = client.post(
            "/auth/login",
            json={"email": f"2fa-{SUFFIX}@mail.com", "password": "password123", "totp_code": _totp_code(setup["secret"])},
        )
        assert with_code.status_code == 200
        assert "access_token" in with_code.json()

        dis_bad = client.post("/auth/2fa/disable", json={"password": "wrong"}, headers={"Authorization": f"Bearer {token}"})
        assert dis_bad.status_code == 401

        dis = client.post("/auth/2fa/disable", json={"password": "password123"}, headers={"Authorization": f"Bearer {token}"})
        assert dis.status_code == 200
        plain = client.post("/auth/login", json={"email": f"2fa-{SUFFIX}@mail.com", "password": "password123"})
        assert "access_token" in plain.json()
    finally:
        _cleanup(inst_id, user_id)


def test_preferences_get_put():
    inst_id, user_id, token = _make_user(f"pr-{SUFFIX}@mail.com")
    try:
        defaults = client.get("/account/preferences", headers={"Authorization": f"Bearer {token}"}).json()
        assert defaults == {
            "email_enabled": True,
            "inapp_enabled": True,
            "eval_published": True,
            "marks_entered": True,
            "assignment_created": True,
        }

        updated = client.put(
            "/account/preferences",
            json={"email_enabled": False, "marks_entered": False},
            headers={"Authorization": f"Bearer {token}"},
        ).json()
        assert updated["email_enabled"] is False
        assert updated["marks_entered"] is False
        assert updated["inapp_enabled"] is True

        again = client.get("/account/preferences", headers={"Authorization": f"Bearer {token}"}).json()
        assert again == updated
    finally:
        _cleanup(inst_id, user_id)


def test_soft_delete_blocks_login_and_auth():
    inst_id, user_id, token = _make_user(f"del-{SUFFIX}@mail.com")
    try:
        r = client.delete("/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200

        assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
        # P0: deactivated accounts get a specific 403 on login.
        r = client.post("/auth/login", json={"email": f"del-{SUFFIX}@mail.com", "password": "password123"})
        assert r.status_code == 403 and "deactivated" in r.json()["detail"]
    finally:
        _cleanup(inst_id, user_id)
