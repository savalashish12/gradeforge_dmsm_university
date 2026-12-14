"""Gap-fill gate: admin user management (list + activate/deactivate)."""
import uuid

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import Institution, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _make_institution(name: str) -> str:
    db = SessionLocal()
    try:
        inst = Institution(name=name)
        db.add(inst)
        db.commit()
        return inst.id
    finally:
        db.close()


def _make_user(inst_id: str, email: str, role: str, active: bool = True) -> str:
    db = SessionLocal()
    try:
        user = User(
            institution_id=inst_id,
            name=f"{role} {email}",
            email=email,
            password_hash=hash_password("password123"),
            role=role,
            is_active=active,
        )
        db.add(user)
        db.commit()
        return user.id
    finally:
        db.close()


def _login(email: str) -> str:
    return client.post("/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def _cleanup(inst_ids, user_ids=None):
    db = SessionLocal()
    try:
        if user_ids:
            db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_(inst_ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _seed() -> dict:
    inst_a = _make_institution(f"UA-{SUFFIX}")
    inst_b = _make_institution(f"UB-{SUFFIX}")
    ids = {
        "inst_a": inst_a,
        "inst_b": inst_b,
        "admin": _make_user(inst_a, f"admin-{SUFFIX}@mail.com", "admin"),
        "teacher": _make_user(inst_a, f"teach-{SUFFIX}@mail.com", "instructor"),
        "student": _make_user(inst_a, f"stu-{SUFFIX}@mail.com", "student"),
        "inactive": _make_user(inst_a, f"off-{SUFFIX}@mail.com", "student", active=False),
        "other": _make_user(inst_b, f"other-{SUFFIX}@mail.com", "student"),
    }
    return ids


def _wipe(ids: dict):
    _cleanup([ids["inst_a"], ids["inst_b"]],
             [ids["admin"], ids["teacher"], ids["student"], ids["inactive"], ids["other"]])


def test_admin_lists_own_institution_users():
    ids = _seed()
    try:
        token = _login(f"admin-{SUFFIX}@mail.com")
        r = client.get("/users", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        emails = {u["email"] for u in r.json()}
        assert f"teach-{SUFFIX}@mail.com" in emails
        assert f"stu-{SUFFIX}@mail.com" in emails
        # Other institution invisible; inactive hidden by default.
        assert f"other-{SUFFIX}@mail.com" not in emails
        assert f"off-{SUFFIX}@mail.com" not in emails
        assert all(u["is_active"] for u in r.json())
    finally:
        _wipe(ids)


def test_admin_list_filters():
    ids = _seed()
    try:
        token = _login(f"admin-{SUFFIX}@mail.com")
        by_role = client.get("/users?role=student", headers={"Authorization": f"Bearer {token}"}).json()
        assert {u["email"] for u in by_role} == {f"stu-{SUFFIX}@mail.com"}

        by_q = client.get(f"/users?q=teach-{SUFFIX}", headers={"Authorization": f"Bearer {token}"}).json()
        assert [u["email"] for u in by_q] == [f"teach-{SUFFIX}@mail.com"]

        with_off = client.get("/users?include_inactive=true", headers={"Authorization": f"Bearer {token}"}).json()
        assert f"off-{SUFFIX}@mail.com" in {u["email"] for u in with_off}
    finally:
        _wipe(ids)


def test_list_users_forbidden_for_non_admin():
    ids = _seed()
    try:
        for email, role in ((f"teach-{SUFFIX}@mail.com", "instructor"), (f"stu-{SUFFIX}@mail.com", "student")):
            db = SessionLocal()
            try:
                u = User(institution_id=ids["inst_a"], name="x", email=f"tmp-{role}-{SUFFIX}@mail.com",
                         password_hash=hash_password("password123"), role=role)
                db.add(u)
                db.commit()
                uid = u.id
            finally:
                db.close()
            t = _login(f"tmp-{role}-{SUFFIX}@mail.com")
            r = client.get("/users", headers={"Authorization": f"Bearer {t}"})
            assert r.status_code == 403, (role, r.text)
            _cleanup([], [uid])
        assert client.get("/users").status_code in (401, 403)
    finally:
        _wipe(ids)


def test_admin_deactivate_and_reactivate():
    ids = _seed()
    try:
        token = _login(f"admin-{SUFFIX}@mail.com")
        off = client.patch(f"/users/{ids['student']}/status", json={"is_active": False},
                           headers={"Authorization": f"Bearer {token}"})
        assert off.status_code == 200
        assert off.json()["is_active"] is False

        # Deactivated account cannot log in (P0: specific 403).
        r = client.post("/auth/login", json={"email": f"stu-{SUFFIX}@mail.com", "password": "password123"})
        assert r.status_code == 403
        assert "deactivated" in r.json()["detail"]

        on = client.patch(f"/users/{ids['student']}/status", json={"is_active": True},
                          headers={"Authorization": f"Bearer {token}"})
        assert on.json()["is_active"] is True
        assert client.post("/auth/login", json={"email": f"stu-{SUFFIX}@mail.com", "password": "password123"}).status_code == 200
    finally:
        _wipe(ids)


def test_admin_cannot_touch_other_institution_or_self():
    ids = _seed()
    try:
        token = _login(f"admin-{SUFFIX}@mail.com")
        r = client.patch(f"/users/{ids['other']}/status", json={"is_active": False},
                         headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 404

        me = client.patch(f"/users/{ids['admin']}/status", json={"is_active": False},
                          headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 400

        ghost = client.patch("/users/00000000-0000-0000-0000-000000000000/status", json={"is_active": False},
                             headers={"Authorization": f"Bearer {token}"})
        assert ghost.status_code == 404
    finally:
        _wipe(ids)
