"""Phase 1 gate: institution A data is invisible to institution B."""
import uuid

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.models import Assignment, Institution, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _register(institution_id: str, who: str) -> str:
    email = f"{who}-{SUFFIX}@x.test"
    r = client.post("/auth/register", json={
        "institution_id": institution_id, "name": who,
        "email": email, "password": "secret123", "role": "instructor",
    })
    assert r.status_code == 201, r.text
    if True:  # test helper: approve pending staff
        _db = SessionLocal()
        try:
            _u = _db.query(User).filter_by(email=email).first()
            if _u:
                _u.approval_status = "approved"
                _db.commit()
        finally:
            _db.close()
    token = client.post("/auth/login", json={"email": email, "password": "secret123"}).json()["access_token"]
    return token


def test_institution_isolation():
    db = SessionLocal()
    try:
        a = Institution(name=f"A-{SUFFIX}")
        b = Institution(name=f"B-{SUFFIX}")
        db.add_all([a, b])
        db.commit()
        aid, bid = a.id, b.id
    finally:
        db.close()

    try:
        ta, tb = _register(aid, "teachA"), _register(bid, "teachB")

        mine = client.post("/assignments", json={"name": "COMP101"},
                           headers={"Authorization": f"Bearer {ta}"})
        assert mine.status_code == 201
        comp_id = mine.json()["id"]

        seen_by_b = client.get("/assignments", headers={"Authorization": f"Bearer {tb}"}).json()
        assert all(x["id"] != comp_id for x in seen_by_b)

        assert client.get(f"/assignments/{comp_id}",
                          headers={"Authorization": f"Bearer {tb}"}).status_code == 403
        assert client.get(f"/assignments/{comp_id}",
                          headers={"Authorization": f"Bearer {ta}"}).status_code == 200
    finally:
        db = SessionLocal()
        try:
            db.query(Assignment).filter(Assignment.institution_id.in_([aid, bid])).delete(synchronize_session=False)
            db.query(User).filter(User.institution_id.in_([aid, bid])).delete(synchronize_session=False)
            db.query(Institution).filter(Institution.id.in_([aid, bid])).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()
