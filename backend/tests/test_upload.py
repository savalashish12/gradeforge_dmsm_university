"""Phase 2 gate: upload validation + ownership. Throwaway rows, cleaned up after."""
import shutil
import uuid
from pathlib import Path

import fitz  # PyMuPDF — builds a real PDF in memory for the test
from fastapi.testclient import TestClient

from app.api.submissions import UPLOAD_ROOT
from app.core.database import SessionLocal
from app.main import app
from app.models.models import Assignment, Institution, Notification, Submission, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _pdf_bytes() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), f"GradeForge upload test {SUFFIX}")
    return doc.tobytes()


def _setup():
    db = SessionLocal()
    try:
        inst = Institution(name=f"U-{SUFFIX}")
        db.add(inst)
        db.commit()
        iid = inst.id
    finally:
        db.close()
    emails = {}
    tokens = {}
    for who, role in (("s1", "student"), ("s2", "student"), ("t1", "instructor")):
        email = f"{who}-{SUFFIX}@x.test"
        r = client.post("/auth/register", json={
            "institution_id": iid, "name": who, "email": email,
            "password": "secret123", "role": role,
        })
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
        tokens[who] = client.post(
            "/auth/login", json={"email": email, "password": "secret123"}).json()["access_token"]
        emails[who] = email
    # assignments are staff-created (students get 403 since Phase 3)
    aide = client.post("/assignments", json={"name": f"A-{SUFFIX}"},
                       headers={"Authorization": f"Bearer {tokens['t1']}"})
    assert aide.status_code == 201
    return iid, tokens, aide.json()["id"]


def _teardown(iid: str, emails: dict):
    db = SessionLocal()
    try:
        subs = db.query(Submission).join(User, User.id == Submission.user_id).filter(
            User.institution_id == iid).all()
        for s in subs:
            shutil.rmtree(Path(s.file_path).parent, ignore_errors=True)
            db.delete(s)
        db.flush()  # force submission DELETEs out before the bulk deletes below
        db.query(Notification).filter_by(institution_id=iid).delete(synchronize_session=False)
        db.query(Assignment).filter_by(institution_id=iid).delete(synchronize_session=False)
        db.query(User).filter(User.email.in_(list(emails.values()))).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=iid).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_upload_flow():
    iid, tokens, aide = _setup()
    try:
        h1 = {"Authorization": f"Bearer {tokens['s1']}"}
        h2 = {"Authorization": f"Bearer {tokens['s2']}"}

        # happy path: real PDF
        r = client.post("/submissions/upload", data={"assignment_id": aide},
                        files={"file": ("report.pdf", _pdf_bytes(), "application/pdf")},
                        headers=h1)
        assert r.status_code == 201, r.text
        assert r.json()["status"] == "QUEUED"
        sid = r.json()["id"]

        db = SessionLocal()
        try:
            row = db.get(Submission, sid)
            assert row is not None and Path(row.file_path).exists()
        finally:
            db.close()

        # mine lists it; the other student cannot see it
        assert any(x["id"] == sid for x in client.get("/submissions/mine", headers=h1).json())
        assert all(x["id"] != sid for x in client.get("/submissions/mine", headers=h2).json())

        # bad type rejected
        bad = client.post("/submissions/upload", data={"assignment_id": aide},
                          files={"file": ("notes.txt", b"hi", "text/plain")}, headers=h1)
        assert bad.status_code == 400

        # unknown assignment rejected
        missing = client.post("/submissions/upload", data={"assignment_id": str(uuid.uuid4())},
                              files={"file": ("r.pdf", _pdf_bytes(), "application/pdf")}, headers=h1)
        assert missing.status_code == 404

        # no token rejected
        anon = client.post("/submissions/upload", data={"assignment_id": aide},
                           files={"file": ("r.pdf", _pdf_bytes(), "application/pdf")})
        assert anon.status_code == 401
        assert client.get("/submissions/mine").status_code == 401
    finally:
        _teardown(iid, {w: f"{w}-{SUFFIX}@x.test" for w in ("s1", "s2", "t1")})
