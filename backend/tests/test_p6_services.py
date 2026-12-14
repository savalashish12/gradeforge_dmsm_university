"""P6 gate: two-stage approvals, fallback, reject remark, PDF once, cancel rule, SLA, documents, cross-inst."""
import shutil
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import fitz
from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    AuditLog,
    Course,
    Department,
    Division,
    Institution,
    IssuedDocument,
    Notification,
    Semester,
    ServiceRequest,
    ServiceRequestEvent,
    ServiceType,
    StudentDocument,
    StudentEnrollment,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_user(db, inst_id, name, who, role, dept_id=None):
    u = User(
        institution_id=inst_id, name=name, email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, department_id=dept_id,
        is_active=True, approval_status="approved",
    )
    db.add(u); db.commit(); db.refresh(u)
    return u


def _login(user):
    r = client.post("/auth/login", json={"email": user.email, "password": "secret123"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _scaffold(tag):
    db = SessionLocal()
    try:
        inst = Institution(name=f"p6-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="UG", code="UG"); db.add(dept); db.commit()
        dept2 = Department(institution_id=inst.id, name="Other", code="OT"); db.add(dept2); db.commit()
        dept3 = Department(institution_id=inst.id, name="Remote", code="RM"); db.add(dept3); db.commit()
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True); db.add(year); db.commit()

        def _course(dept_, name, code):
            c = Course(institution_id=inst.id, department_id=dept_.id, name=name, code=code, wing="ug", term_type="semester")
            db.add(c); db.flush()
            sem = Semester(academic_year_id=year.id, course_id=c.id, name="Sem 1", number=1); db.add(sem); db.flush()
            div = Division(semester_id=sem.id, name="A"); db.add(div); db.flush()
            return c, sem, div

        _c1, sem1, div1 = _course(dept, "BSc", "BSC")
        _c3, sem3, div3 = _course(dept3, "BCom", "BCOM")

        admin = _mk_user(db, inst.id, "Admin One", f"{tag}-admin", "admin")
        hod = _mk_user(db, inst.id, "Hod Ug", f"{tag}-hod", "hod", dept_id=dept.id)
        hod_other = _mk_user(db, inst.id, "Hod Other", f"{tag}-hod2", "hod", dept_id=dept2.id)
        s1 = _mk_user(db, inst.id, "Asha Student", f"{tag}-s1", "student")
        s3 = _mk_user(db, inst.id, "Chetan Remote", f"{tag}-s3", "student")
        db.add(StudentEnrollment(institution_id=inst.id, user_id=s1.id, semester_id=sem1.id, division_id=div1.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=s3.id, semester_id=sem3.id, division_id=div3.id))
        db.commit()
        tok = {"admin": _login(admin), "hod": _login(hod), "hod_other": _login(hod_other), "s1": _login(s1), "s3": _login(s3)}
        r = client.post("/services/types", json={"name": "Bonafide Certificate", "code": "bonafide", "requires_hod": True, "sla_days": 3}, headers=_auth(tok["admin"]))
        assert r.status_code == 201, r.text
        return {"inst": inst.id, "tok": tok, "type_id": r.json()["id"], "s1_id": s1.id, "s3_id": s3.id}
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        files = [d.file_path for d in db.query(StudentDocument).filter_by(institution_id=inst_id).all()]
        db.query(AuditLog).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(ServiceRequestEvent).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(StudentDocument).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(ServiceRequest).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(IssuedDocument).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(ServiceType).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sem_ids = [s.id for s in db.query(Semester).join(Course).filter(Course.institution_id == inst_id).all()]
        if sem_ids:
            db.query(StudentEnrollment).filter(StudentEnrollment.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(AcademicYear).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Course).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(User).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Department).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=inst_id).delete(synchronize_session=False)
        db.commit()
        for path in files:
            # Guard: never rmtree a relative path (Path("x.pdf").parent == "." would wipe the cwd!).
            if Path(path).is_absolute():
                shutil.rmtree(Path(path).parent, ignore_errors=True)
    finally:
        db.close()


def _create(s, who="s1", purpose="Bonafide for internship"):
    r = client.post("/services/requests", json={"type_id": s["type_id"], "purpose": purpose}, headers=_auth(s["tok"][who]))
    assert r.status_code == 201, r.text
    return r.json()


def test_two_stage_approval_pdf_once_and_revoke():
    s = _scaffold("stages")
    try:
        req = _create(s)
        assert req["status"] == "submitted" and req["current_stage"] == "hod"
        rid = req["id"]

        r = client.patch(f"/services/requests/{rid}/review", json={"action": "approve", "remark": "ok"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 200 and r.json()["status"] == "in_review" and r.json()["current_stage"] == "admin"

        assert client.post(f"/services/requests/{rid}/cancel", headers=_auth(s["tok"]["s1"])).status_code == 409

        r = client.patch(f"/services/requests/{rid}/review", json={"action": "approve"}, headers=_auth(s["tok"]["admin"]))
        assert r.status_code == 200 and r.json()["status"] == "issued" and r.json()["issued_code"]
        code = r.json()["issued_code"]

        assert client.patch(f"/services/requests/{rid}/review", json={"action": "approve"}, headers=_auth(s["tok"]["admin"])).status_code == 409
        db = SessionLocal()
        try:
            assert db.query(IssuedDocument).filter_by(code=code).count() == 1
            actions = [e.action for e in db.query(ServiceRequestEvent).filter_by(request_id=rid).order_by(ServiceRequestEvent.created_at).all()]
            assert actions == ["submitted", "approved", "issued"], actions
        finally:
            db.close()

        r = client.get(f"/services/requests/{rid}/download", headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 200 and r.content[:4] == b"%PDF"
        text = "\n".join(page.get_text() for page in fitz.open(stream=r.content, filetype="pdf"))
        assert "Bonafide Certificate" in text and "Asha Student" in text and "Bonafide for internship" in text

        assert client.get(f"/public/verify/{code}").json()["status"] == "valid"
        assert client.post(f"/issued-documents/{code}/revoke", headers=_auth(s["tok"]["admin"])).status_code == 200
        assert client.get(f"/public/verify/{code}").json()["status"] == "revoked"
    finally:
        _wipe(s["inst"])


def test_fallback_admin_other_hod_and_reject_remark():
    s = _scaffold("fallback")
    try:
        req3 = _create(s, who="s3", purpose="Bonafide needed")
        assert req3["current_stage"] == "admin"
        assert client.patch(f"/services/requests/{req3['id']}/review", json={"action": "approve"}, headers=_auth(s["tok"]["hod"])).status_code == 403

        req1 = _create(s)
        assert req1["current_stage"] == "hod"
        assert client.patch(f"/services/requests/{req1['id']}/review", json={"action": "approve"}, headers=_auth(s["tok"]["hod_other"])).status_code == 403
        r = client.patch(f"/services/requests/{req1['id']}/review", json={"action": "reject"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 400
        r = client.patch(f"/services/requests/{req1['id']}/review", json={"action": "reject", "remark": "incomplete details"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 200 and r.json()["status"] == "rejected"
        db = SessionLocal()
        try:
            assert db.query(Notification).filter_by(user_id=s["s1_id"]).count() >= 1
        finally:
            db.close()
        req2 = _create(s, purpose="second")
        r = client.post(f"/services/requests/{req2['id']}/cancel", headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 200 and r.json()["status"] == "cancelled"
    finally:
        _wipe(s["inst"])


def test_sla_overdue_and_reminder():
    s = _scaffold("sla")
    try:
        req = _create(s)
        db = SessionLocal()
        try:
            row = db.get(ServiceRequest, req["id"])
            row.sla_due_at = datetime.now(timezone.utc) - timedelta(hours=1)
            db.commit()
            q = client.get("/services/queue", headers=_auth(s["tok"]["hod"]))
            assert q.status_code == 200
            item = [x for x in q.json() if x["id"] == req["id"]][0]
            assert item["overdue"] is True

            req2 = _create(s, purpose="urgent one")
            row2 = db.get(ServiceRequest, req2["id"])
            row2.sla_due_at = datetime.now(timezone.utc) + timedelta(hours=12)
            db.commit()
            hod_id = db.query(User).filter(User.email.like(f"%-hod-{SUFFIX}@x.test")).first().id
            before = db.query(Notification).filter_by(user_id=hod_id).count()
            q2 = client.get("/services/queue", headers=_auth(s["tok"]["hod"]))
            assert q2.status_code == 200
            after = db.query(Notification).filter_by(user_id=hod_id).count()
            assert after > before
            assert db.query(ServiceRequestEvent).filter_by(request_id=req2["id"], action="sla_reminder").first() is not None
        finally:
            db.close()
    finally:
        _wipe(s["inst"])


def test_documents_verify_reject_types_and_cross_inst():
    s = _scaffold("docs")
    try:
        pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"
        r = client.post("/services/documents", data={"doc_type": "id_proof"}, files={"file": ("id.pdf", pdf, "application/pdf")}, headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 201, r.text
        doc_id = r.json()["id"]
        assert r.json()["status"] == "uploaded"

        assert client.patch(f"/documents/{doc_id}/verify", json={"action": "verify"}, headers=_auth(s["tok"]["hod_other"])).status_code == 403
        r = client.patch(f"/documents/{doc_id}/verify", json={"action": "verify", "remark": "clear copy"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 200 and r.json()["status"] == "verified" and r.json()["verified_at"]

        r = client.post("/services/documents", data={"doc_type": "other"}, files={"file": ("x.pdf", pdf, "application/pdf")}, headers=_auth(s["tok"]["s1"]))
        doc2 = r.json()["id"]
        assert client.patch(f"/documents/{doc2}/verify", json={"action": "reject"}, headers=_auth(s["tok"]["hod"])).status_code == 400
        r = client.patch(f"/documents/{doc2}/verify", json={"action": "reject", "remark": "blurry"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 200 and r.json()["status"] == "rejected"

        db = SessionLocal()
        try:
            other_inst = Institution(name=f"p6-other-{SUFFIX}"); db.add(other_inst); db.commit()
            other_stu = _mk_user(db, other_inst.id, "Other Stu", "other-stu", "student")
            other_doc = StudentDocument(institution_id=other_inst.id, student_id=other_stu.id, doc_type="other", file_path="x.pdf")
            db.add(other_doc); db.commit()
            od_id, oi_id = other_doc.id, other_inst.id
        finally:
            db.close()
        try:
            assert client.patch(f"/documents/{od_id}/verify", json={"action": "verify"}, headers=_auth(s["tok"]["admin"])).status_code == 404
        finally:
            _wipe(oi_id)

        r = client.patch(f"/services/types/{s['type_id']}", json={"sla_days": 7}, headers=_auth(s["tok"]["admin"]))
        assert r.status_code == 200 and r.json()["sla_days"] == 7
        assert client.patch(f"/services/types/{s['type_id']}", json={"sla_days": 9}, headers=_auth(s["tok"]["s1"])).status_code == 403
    finally:
        _wipe(s["inst"])
