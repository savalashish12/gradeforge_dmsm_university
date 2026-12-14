"""Phase 3 gate (API + security): rubric CRUD, role guards, credential hygiene.

Embeddings are MOCKED (no 420MB download). Throwaway rows, cleaned up after.
"""
import json
import uuid

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    Assignment,
    Institution,
    Notification,
    Rubric,
    RubricCriterion,
    User,
)
import app.services.embedder as embedder_mod

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]

CRITERIA = [
    {"name": "Code Quality", "weight": 30, "max_score": 30, "description": "Clean code"},
    {"name": "Functionality", "weight": 30, "max_score": 30, "description": "It works"},
    {"name": "Docs", "weight": 20, "max_score": 20, "description": "Clear docs"},
    {"name": "Innovation", "weight": 20, "max_score": 20, "description": "New ideas"},
]

# keep the suite fast + offline: fake 8-dim vectors instead of the real model
embedder_mod.embed_texts = lambda texts: [[0.0] * 8 for _ in texts]  # noqa: E731


def _mkuser(iid: str, who: str, role: str) -> str:
    email = f"{who}-{SUFFIX}@x.test"
    r = client.post("/auth/register", json={
        "institution_id": iid, "name": who, "email": email,
        "password": "secret123", "role": role})
    assert r.status_code == 201, r.text
    if role in ("instructor", "hod"):
        _db = SessionLocal()
        try:
            _u = _db.query(User).filter_by(email=email).first()
            if _u:
                _u.approval_status = "approved"
                _db.commit()
        finally:
            _db.close()
    return client.post("/auth/login",
                       json={"email": email, "password": "secret123"}).json()["access_token"]


def _setup():
    db = SessionLocal()
    try:
        a = Institution(name=f"RA-{SUFFIX}")
        b = Institution(name=f"RB-{SUFFIX}")
        db.add_all([a, b])
        db.commit()
        aid, bid = a.id, b.id
    finally:
        db.close()
    return aid, bid


def _teardown(aid: str, bid: str):
    db = SessionLocal()
    try:
        crit_ids = [c.id for c in db.query(RubricCriterion).join(
            Rubric, Rubric.id == RubricCriterion.rubric_id).filter(
            Rubric.institution_id.in_([aid, bid])).all()]
        for cid in crit_ids:
            db.query(RubricCriterion).filter_by(id=cid).delete(synchronize_session=False)
        db.flush()
        db.query(Notification).filter(
            Notification.institution_id.in_([aid, bid])).delete(synchronize_session=False)
        db.query(Assignment).filter(Assignment.institution_id.in_([aid, bid])).delete(
            synchronize_session=False)
        db.query(Rubric).filter(Rubric.institution_id.in_([aid, bid])).delete(
            synchronize_session=False)
        db.query(User).filter(User.institution_id.in_([aid, bid])).delete(
            synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_([aid, bid])).delete(
            synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _no_secrets(resp) -> None:
    body = resp.text if hasattr(resp, "text") else json.dumps(resp)
    assert "password_hash" not in body
    assert "$2b$" not in body  # bcrypt hash prefix must never leak
    assert settings.SECRET_KEY not in body


def test_rubrics_and_guards():
    aid, bid = _setup()
    try:
        ta = _mkuser(aid, "teachA", "instructor")
        sa = _mkuser(aid, "studA", "student")
        tb = _mkuser(bid, "teachB", "instructor")
        ha = {"Authorization": f"Bearer {ta}"}
        hsa = {"Authorization": f"Bearer {sa}"}
        hb = {"Authorization": f"Bearer {tb}"}

        # instructor creates rubric -> embedded flags true (mocked vectors)
        r = client.post("/rubrics", json={
            "name": "Code Rubric", "assignment_type": "code", "criteria": CRITERIA}, headers=ha)
        assert r.status_code == 201, r.text
        assert all(c["embedded"] for c in r.json()["criteria"])
        rid = r.json()["id"]
        _no_secrets(r)

        # student cannot create rubrics or assignments
        assert client.post("/rubrics", json={
            "name": "X", "criteria": CRITERIA}, headers=hsa).status_code == 403
        assert client.post("/assignments", json={"name": "X"}, headers=hsa).status_code == 403

        # bad weights rejected
        bad = [dict(CRITERIA[0], weight=10), *CRITERIA[1:]]
        assert client.post("/rubrics", json={
            "name": "Bad", "criteria": bad}, headers=ha).status_code == 400

        # cross-institution rubric invisible
        assert client.get(f"/rubrics/{rid}", headers=hb).status_code == 403
        assert all(x["id"] != rid for x in client.get("/rubrics", headers=hb).json())

        # assignment links rubric; students see it read-only
        ar = client.post("/assignments", json={"name": "Proj", "rubric_id": rid}, headers=ha)
        assert ar.status_code == 201 and ar.json()["rubric_id"] == rid
        detail = client.get(f"/assignments/{ar.json()['id']}", headers=hsa).json()
        assert detail["rubric"]["name"] == "Code Rubric"
        _no_secrets(detail)

        # security regressions: admin self-register blocked, anon institution blocked
        assert client.post("/auth/register", json={
            "institution_id": aid, "name": "root", "email": f"root-{SUFFIX}@x.test",
            "password": "secret123", "role": "admin"}).status_code == 400
        assert client.post("/institutions", json={"name": "Evil"}).status_code in (401, 403)

        # credential hygiene on auth responses
        for resp in (
            client.post("/auth/login", json={
                "email": f"studA-{SUFFIX}@x.test", "password": "secret123"}),
            client.get("/auth/me", headers=hsa),
        ):
            _no_secrets(resp)
    finally:
        _teardown(aid, bid)
