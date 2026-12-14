"""P9 hardening gate: password policy, request-id/errors, /health, HOD approval scope, upload signature, retry."""
import uuid

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import Assignment, Department, Institution, Submission, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _mk_user(db, inst_id, who, role, dept_id=None, approval="approved"):
    u = User(
        institution_id=inst_id, name=who.title(), email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, department_id=dept_id,
        is_active=True, approval_status=approval,
    )
    db.add(u); db.commit(); db.refresh(u)
    db.expunge(u)
    return u


def _login(user):
    r = client.post("/auth/login", json={"email": user.email, "password": "secret123"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _scaffold():
    db = SessionLocal()
    try:
        inst = Institution(name=f"p9-{SUFFIX}"); db.add(inst); db.commit()
        d1 = Department(institution_id=inst.id, name="CS", code="CS")
        d2 = Department(institution_id=inst.id, name="COM", code="COM")
        db.add_all([d1, d2]); db.commit()
        hod = _mk_user(db, inst.id, "hod", "hod", dept_id=d1.id)
        teach_mine = _mk_user(db, inst.id, "teachmine", "instructor", dept_id=d1.id, approval="pending")
        teach_other = _mk_user(db, inst.id, "teachother", "instructor", dept_id=d2.id, approval="pending")
        student = _mk_user(db, inst.id, "stud", "student")
        staff = _mk_user(db, inst.id, "staff", "instructor", dept_id=d1.id)
        return {"inst": inst.id, "d1": d1.id, "d2": d2.id, "hod": hod,
                "mine": teach_mine, "other": teach_other, "student": student, "staff": staff}
    finally:
        db.close()


def _wipe(s):
    db = SessionLocal()
    try:
        db.query(Submission).filter(
            Submission.assignment_id.in_(
                db.query(Assignment.id).filter_by(institution_id=s["inst"]))).delete(synchronize_session=False)
        db.query(Assignment).filter_by(institution_id=s["inst"]).delete(synchronize_session=False)
        db.query(User).filter_by(institution_id=s["inst"]).delete(synchronize_session=False)
        db.query(Department).filter_by(institution_id=s["inst"]).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=s["inst"]).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_weak_passwords_rejected_on_register():
    for pw in ("short1", "onlyletters", "12345678"):
        r = client.post("/auth/register", json={
            "name": "Weak", "email": f"weak-{SUFFIX}-{len(pw)}@x.test",
            "password": pw, "role": "student",
        })
        assert r.status_code == 400, (pw, r.text)
        assert "8 characters" in r.json()["detail"]


def test_health_has_request_id_and_error_shape():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.headers.get("x-request-id")
    r = client.get("/no-such-route-xyz")
    assert r.status_code == 404
    body = r.json()
    assert body["detail"]
    assert body["request_id"]
    assert body["error"]["code"] == 404


def test_hod_pending_scope_and_approval():
    s = _scaffold()
    try:
        tok = _login(s["hod"])
        h = {"Authorization": f"Bearer {tok}"}
        r = client.get("/users/pending", headers=h)
        assert r.status_code == 200, r.text
        ids = {u["id"] for u in r.json()}
        assert s["mine"].id in ids
        assert s["other"].id not in ids
        # Cannot approve another department's teacher.
        r = client.patch(f"/users/{s['other'].id}/approval", headers=h,
                         json={"approval_status": "approved"})
        assert r.status_code == 403, r.text
        # Can approve own department's teacher.
        r = client.patch(f"/users/{s['mine'].id}/approval", headers=h,
                         json={"approval_status": "approved"})
        assert r.status_code == 200, r.text
    finally:
        _wipe(s)


def test_upload_rejects_fake_pdf_and_retry_guards():
    s = _scaffold()
    db = SessionLocal()
    try:
        staff = s["hod"]
        a = Assignment(institution_id=s["inst"], name="A1")
        db.add(a); db.commit(); db.refresh(a)
        sub = Submission(assignment_id=a.id, user_id=s["student"].id,
                         file_path="nowhere.pdf", status="QUEUED")
        db.add(sub); db.commit(); db.refresh(sub)
        aid, sid = a.id, sub.id
    finally:
        db.close()
    try:
        tok = _login(s["student"])
        r = client.post("/submissions/upload", data={"assignment_id": aid},
                        files={"file": ("fake.pdf", b"not a real pdf", "application/pdf")},
                        headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code == 400, r.text
        staff_tok = _login(s["staff"])
        r = client.post(f"/submissions/{sid}/retry",
                        headers={"Authorization": f"Bearer {staff_tok}"})
        assert r.status_code == 409, r.text
        r = client.post(f"/submissions/{uuid.uuid4()}/retry",
                        headers={"Authorization": f"Bearer {staff_tok}"})
        assert r.status_code == 404, r.text
    finally:
        _wipe(s)
