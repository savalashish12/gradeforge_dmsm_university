"""Remaining-items gate: services units (marks/key/uploads/audit), rich /auth/me,
role-change audit, evaluation-publish audit."""
import uuid
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.core.uploads import (
    MAX_SUBMISSION_BYTES,
    random_stored_name,
    sniff_doc_type,
    validate_submission_upload,
)
from app.main import app
from app.models.models import (
    AcademicYear,
    Assignment,
    AuditLog,
    Course,
    Department,
    Division,
    Evaluation,
    HumanReview,
    Institution,
    Notification,
    Rubric,
    RubricCriterion,
    Semester,
    StudentEnrollment,
    Submission,
    User,
)
from app.services.attendance_key import generate_key, hash_key, verify_key
from app.services.audit import write_audit
from app.services.marks_engine import grade_for, pass_mark, subject_pct, term_result

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


# ---------------- services units ----------------

def test_marks_engine_boundaries():
    assert grade_for(85, "ug") == {"grade": "O", "points": 10.0}
    assert grade_for(84.9, "ug")["grade"] == "A+"
    assert grade_for(90, "junior") == {"grade": "Distinction", "points": None}
    assert grade_for(34.9, "junior")["grade"] == "Fail"
    assert pass_mark("junior") == 35.0 and pass_mark("ug") == 40.0
    junior = term_result([{"pct": 80, "credits": 4}], "junior")
    assert junior["sgpa"] is None and junior["result"] == "Pass"
    ug = term_result([{"pct": 90, "credits": 4}, {"pct": 60, "credits": 2}], "ug")
    assert ug["sgpa"] == 9.0 and ug["failed"] == []
    failed = term_result([{"pct": 39, "credits": 4}], "ug")
    assert failed["result"] == "Fail" and failed["failed"] == [0]
    assert subject_pct([{"obtained": 18, "max_marks": 20, "weight_pct": 50},
                        {"obtained": 40, "max_marks": 100, "weight_pct": 50}]) == 65.0


def test_attendance_key_service():
    key = generate_key()
    assert len(key) == 6
    assert verify_key(key.lower(), hash_key(key)) is True
    assert verify_key("ZZZZZZ", hash_key(key)) is False
    assert verify_key("", hash_key(key)) is False


def test_upload_helper_rules():
    assert sniff_doc_type(b"%PDF-1.7 x") == "pdf"
    assert sniff_doc_type(b"\xff\xd8\xff\xe0") == "jpg"
    assert sniff_doc_type(b"\x89PNG\r\n\x1a\n") == "png"
    assert sniff_doc_type(b"hello") is None
    assert validate_submission_upload("a.pdf", b"%PDF-1.7") == ".pdf"
    assert validate_submission_upload("a.docx", b"PK\x03\x04rest") == ".docx"
    with pytest.raises(HTTPException) as exc:
        validate_submission_upload("a.pdf", b"not a pdf")
    assert exc.value.status_code == 400
    with pytest.raises(HTTPException):
        validate_submission_upload("a.txt", b"%PDF-1.7")
    with pytest.raises(HTTPException):
        validate_submission_upload("a.docx", b"PK\x03\x04" + b"x" * (MAX_SUBMISSION_BYTES + 1))
    name = random_stored_name(".pdf")
    assert name.endswith(".pdf") and len(name) == 32 + 4


# ---------------- integration scaffold ----------------

def _mk_user(db, inst_id, who, role, dept_id=None, roll=None):
    u = User(
        institution_id=inst_id, name=who.title(), email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, department_id=dept_id,
        roll_number=roll, is_active=True, approval_status="approved",
    )
    db.add(u); db.commit(); db.refresh(u); db.expunge(u)
    return u


def _login(user):
    r = client.post("/auth/login", json={"email": user.email, "password": "secret123"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _scaffold():
    db = SessionLocal()
    try:
        inst = Institution(name=f"p10-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="Computer Science", code="CS"); db.add(dept); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BCA", code="BCA", wing="ug", term_type="semester")
        db.add(course); db.commit()
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True); db.add(year); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Semester 1", number=1); db.add(sem); db.commit()
        div = Division(semester_id=sem.id, name="BCA-A"); db.add(div); db.commit()
        admin = _mk_user(db, inst.id, "admin", "admin")
        hod = _mk_user(db, inst.id, "hod", "hod", dept_id=dept.id)
        teacher = _mk_user(db, inst.id, "teach", "instructor", dept_id=dept.id)
        student = _mk_user(db, inst.id, "stud", "student", roll="UGCS-01")
        db.add(StudentEnrollment(institution_id=inst.id, user_id=student.id, semester_id=sem.id, division_id=div.id))
        db.commit()
        return {"inst": inst.id, "dept": dept.id, "admin": admin, "hod": hod,
                "teacher": teacher, "student": student}
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        ev_ids = [e.id for e in db.query(Evaluation).join(Submission, Submission.id == Evaluation.submission_id)
                  .join(Assignment, Assignment.id == Submission.assignment_id)
                  .filter(Assignment.institution_id == inst_id).all()]
        if ev_ids:
            db.query(HumanReview).filter(HumanReview.evaluation_id.in_(ev_ids)).delete(synchronize_session=False)
            db.query(Evaluation).filter(Evaluation.id.in_(ev_ids)).delete(synchronize_session=False)
        sub_ids = [s.id for s in db.query(Submission).join(Assignment, Assignment.id == Submission.assignment_id)
                   .filter(Assignment.institution_id == inst_id).all()]
        if sub_ids:
            db.query(Submission).filter(Submission.id.in_(sub_ids)).delete(synchronize_session=False)
        db.query(Assignment).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(RubricCriterion).filter(
            RubricCriterion.rubric_id.in_(
                db.query(Rubric.id).filter_by(institution_id=inst_id))).delete(synchronize_session=False)
        db.query(Rubric).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(StudentEnrollment).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        course_ids = [c.id for c in db.query(Course.id).filter_by(institution_id=inst_id).all()]
        sem_ids = [s.id for s in db.query(Semester.id).filter(Semester.course_id.in_(course_ids)).all()] if course_ids else []
        if sem_ids:
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(Course).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(AcademicYear).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(User).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Department).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=inst_id).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_me_payload_is_rich():
    s = _scaffold()
    try:
        tok = _login(s["student"])
        r = client.get("/auth/me", headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code == 200, r.text
        me = r.json()
        assert me["roll_number"] == "UGCS-01"
        assert me["programme_name"] == "BCA"
        assert me["division_name"] == "BCA-A"
        assert "department_name" in me and "email_verified" in me
    finally:
        _wipe(s["inst"])


def test_role_change_audited_and_scoped():
    s = _scaffold()
    try:
        admin_tok = _login(s["admin"])
        hod_tok = _login(s["hod"])
        h_admin = {"Authorization": f"Bearer {admin_tok}"}
        target = s["student"].id
        r = client.patch(f"/users/{target}/role", headers={"Authorization": f"Bearer {hod_tok}"},
                         json={"role": "instructor"})
        assert r.status_code == 403, r.text
        r = client.patch(f"/users/{target}/role", headers=h_admin, json={"role": "bogus"})
        assert r.status_code == 400, r.text
        r = client.patch(f"/users/{s['admin'].id}/role", headers=h_admin, json={"role": "hod"})
        assert r.status_code == 400, r.text
        r = client.patch(f"/users/{target}/role", headers=h_admin, json={"role": "instructor"})
        assert r.status_code == 200 and r.json()["role"] == "instructor", r.text
        db = SessionLocal()
        try:
            row = db.query(AuditLog).filter_by(action="user_role_change", target_id=target).first()
            assert row is not None and row.detail["to"] == "instructor" and row.detail["from"] == "student"
        finally:
            db.close()
    finally:
        _wipe(s["inst"])


def test_write_audit_unit_and_publish_audit():
    s = _scaffold()
    db = SessionLocal()
    try:
        rubric = Rubric(institution_id=s["inst"], name="R1", assignment_type="essay", version=1)
        db.add(rubric); db.flush()
        crit = RubricCriterion(rubric_id=rubric.id, name="Clarity", weight=100, max_score=100, description="Be clear")
        db.add(crit); db.flush()
        assignment = Assignment(institution_id=s["inst"], name="A1")
        db.add(assignment); db.flush()
        sub = Submission(assignment_id=assignment.id, user_id=s["student"].id, file_path="x.pdf", status="DONE")
        db.add(sub); db.flush()
        ev = Evaluation(submission_id=sub.id, rubric_id=rubric.id, rubric_version=1, status="FLAGGED",
                        final_score=80.0, consistency_flag=True,
                        final_feedback=[{"criteria_id": crit.id, "score": 80.0}])
        db.add(ev); db.flush()
        db.add(HumanReview(evaluation_id=ev.id, instructor_id=s["teacher"].id, criteria_id=crit.id,
                           action="ACCEPT", reviewed_at=datetime.now(timezone.utc)))
        audit_row = write_audit(db, db.get(User, s["teacher"].id), "unit_probe", "evaluation", ev.id, {"ok": True})
        assert audit_row.action == "unit_probe" and audit_row.target_type == "evaluation"
        db.commit()
        ev_id = ev.id
    finally:
        db.close()
    try:
        tok = _login(s["teacher"])
        r = client.post(f"/evaluations/{ev_id}/publish", headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code == 200, r.text
        db = SessionLocal()
        try:
            row = db.query(AuditLog).filter_by(action="evaluation_publish", target_id=ev_id).first()
            assert row is not None and row.detail["score"] == 80.0
        finally:
            db.close()
    finally:
        _wipe(s["inst"])
