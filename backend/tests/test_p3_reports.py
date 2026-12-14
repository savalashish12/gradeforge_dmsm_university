"""P3 gate: progress PDF (published-only), authorization matrix, verify/revoke, code uniqueness."""
import uuid
from datetime import date

import fitz
from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    Assignment,
    AttendanceRecord,
    AttendanceSession,
    Course,
    Department,
    Division,
    Evaluation,
    Institution,
    IssuedDocument,
    Mark,
    MarkChangelog,
    MarkComponent,
    Notification,
    ResultPublication,
    Rubric,
    Semester,
    StudentEnrollment,
    Subject,
    Submission,
    TeacherSubject,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_user(db, inst_id, name, who, role, roll=None, dept_id=None):
    u = User(
        institution_id=inst_id, name=name, email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, roll_number=roll,
        department_id=dept_id, is_active=True, approval_status="approved",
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
        inst = Institution(name=f"p3-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="Dept", code="D"); db.add(dept); db.commit()
        dept2 = Department(institution_id=inst.id, name="Dept2", code="D2"); db.add(dept2); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc CS", code="BSC", wing="ug", term_type="semester")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, year]); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1); db.add(sem); db.commit()
        div = Division(semester_id=sem.id, name="A")
        pub = Subject(semester_id=sem.id, name="PubSubject", code="PUB", credits=4)
        hid = Subject(semester_id=sem.id, name="HiddenSubject", code="HID", credits=4)
        db.add_all([div, pub, hid]); db.commit()

        teacher = _mk_user(db, inst.id, "Teacher One", f"{tag}-teacher", "instructor", dept_id=dept.id)
        hod = _mk_user(db, inst.id, "Hod One", f"{tag}-hod", "hod", dept_id=dept.id)
        hod_other = _mk_user(db, inst.id, "Hod Other", f"{tag}-hod2", "hod", dept_id=dept2.id)
        admin = _mk_user(db, inst.id, "Admin One", f"{tag}-admin", "admin")
        s1 = _mk_user(db, inst.id, "Asha Student", f"{tag}-s1", "student", roll="R1")
        s2 = _mk_user(db, inst.id, "Bala Student", f"{tag}-s2", "student", roll="R2")

        for subj in (pub, hid):
            db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=subj.id, division_id=div.id))
        for stu in (s1, s2):
            db.add(StudentEnrollment(institution_id=inst.id, user_id=stu.id, semester_id=sem.id, division_id=div.id))
        comps = {}
        for key, subj, marks in (("pub", pub, 80), ("hid", hid, 90)):
            comp = MarkComponent(institution_id=inst.id, subject_id=subj.id, name="Exam", max_marks=100, weight_pct=100, component_type="external")
            db.add(comp); db.flush(); comps[key] = comp.id
            db.add(Mark(institution_id=inst.id, component_id=comp.id, user_id=s1.id, marks_obtained=marks, recorded_by=teacher.id))
        for i in range(4):
            sess = AttendanceSession(
                institution_id=inst.id, subject_id=pub.id, division_id=div.id,
                created_by=teacher.id, session_type="ENTRY", session_date=date(2026, 1, i + 1),
            )
            db.add(sess); db.flush()
            if i < 3:
                db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=s1.id, status="PRESENT"))
        rubric = Rubric(institution_id=inst.id, name="R", assignment_type="essay", version=1); db.add(rubric); db.flush()
        assign = Assignment(institution_id=inst.id, name="A1", rubric_id=rubric.id); db.add(assign); db.flush()
        sub = Submission(assignment_id=assign.id, user_id=s1.id, file_path="x.pdf", status="DONE")
        db.add(sub); db.flush()
        db.add(Evaluation(submission_id=sub.id, rubric_id=rubric.id, rubric_version=1, status="DONE", final_score=80.0))
        db.commit()

        tokens = {
            "teacher": _login(teacher), "hod": _login(hod), "hod_other": _login(hod_other),
            "admin": _login(admin), "s1": _login(s1), "s2": _login(s2),
        }
        ids = {
            "inst": inst.id, "pub": pub.id, "hid": hid.id, "div": div.id,
            "s1_id": s1.id, "s2_id": s2.id,
        }
        r = client.post("/marks/publish", json={"subject_id": pub.id, "division_id": div.id}, headers=_auth(tokens["teacher"]))
        assert r.status_code == 201, r.text
        return {**ids, "tok": tokens}
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        db.query(IssuedDocument).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(ResultPublication).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        mark_ids = [m.id for m in db.query(Mark).filter_by(institution_id=inst_id).all()]
        if mark_ids:
            db.query(MarkChangelog).filter(MarkChangelog.mark_id.in_(mark_ids)).delete(synchronize_session=False)
        db.query(Mark).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(MarkComponent).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sess_ids = [s.id for s in db.query(AttendanceSession).filter_by(institution_id=inst_id).all()]
        if sess_ids:
            db.query(AttendanceRecord).filter(AttendanceRecord.session_id.in_(sess_ids)).delete(synchronize_session=False)
            db.query(AttendanceSession).filter(AttendanceSession.id.in_(sess_ids)).delete(synchronize_session=False)
        sub_ids = [
            s.id for s in db.query(Submission)
            .join(User, User.id == Submission.user_id)
            .filter(User.institution_id == inst_id).all()
        ]
        if sub_ids:
            db.query(Evaluation).filter(Evaluation.submission_id.in_(sub_ids)).delete(synchronize_session=False)
            db.query(Submission).filter(Submission.id.in_(sub_ids)).delete(synchronize_session=False)
        db.query(Assignment).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Rubric).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sem_ids = [s.id for s in db.query(Semester).join(Course).filter(Course.institution_id == inst_id).all()]
        if sem_ids:
            db.query(StudentEnrollment).filter(StudentEnrollment.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(TeacherSubject).filter(TeacherSubject.institution_id == inst_id).delete(synchronize_session=False)
            db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(AcademicYear).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Course).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(User).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Department).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=inst_id).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _pdf_text(resp):
    doc = fitz.open(stream=resp.content, filetype="pdf")
    return "\n".join(page.get_text() for page in doc)


def _latest_code():
    db = SessionLocal()
    try:
        doc = db.query(IssuedDocument).order_by(IssuedDocument.issued_at.desc()).first()
        return doc.code if doc else None
    finally:
        db.close()


def test_student_download_pdf_published_only_and_verify():
    s = _scaffold("dl")
    try:
        r = client.get(f"/reports/student/{s['s1_id']}/progress.pdf", headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 200, r.text
        assert r.content[:4] == b"%PDF" and len(r.content) > 1000
        text = _pdf_text(r)
        assert "PubSubject" in text
        assert "HiddenSubject" not in text
        assert "Not an official marksheet" in text
        assert "75.0%" in text
        assert "SGPA" in text
        code1 = _latest_code()
        assert code1 and 10 <= len(code1) <= 12

        r2 = client.get(f"/reports/student/{s['s1_id']}/progress.pdf", headers=_auth(s["tok"]["s1"]))
        assert r2.status_code == 200
        code2 = _latest_code()
        assert code2 != code1

        v = client.get(f"/public/verify/{code1}").json()
        assert v["status"] == "valid"
        assert v["student_name_masked"] == "Asha S."
        assert "Asha Student" not in str(v)
        assert v["programme"] == "BSc CS"
    finally:
        _wipe(s["inst"])


def test_authorization_matrix():
    s = _scaffold("authz")
    try:
        url = f"/reports/student/{s['s1_id']}/progress.pdf"
        assert client.get(url, headers=_auth(s["tok"]["s2"])).status_code == 403
        assert client.get(url, headers=_auth(s["tok"]["teacher"])).status_code == 200
        assert client.get(url, headers=_auth(s["tok"]["hod"])).status_code == 200
        assert client.get(url, headers=_auth(s["tok"]["hod_other"])).status_code == 403
        assert client.get(url, headers=_auth(s["tok"]["admin"])).status_code == 200
        db = SessionLocal()
        try:
            other_inst = Institution(name=f"p3-other-{SUFFIX}"); db.add(other_inst); db.commit()
            other_stu = _mk_user(db, other_inst.id, "Other Stu", "other-stu", "student")
            oid = other_stu.id
            other_inst_id = other_inst.id
        finally:
            db.close()
        try:
            assert client.get(f"/reports/student/{oid}/progress.pdf", headers=_auth(s["tok"]["admin"])).status_code == 404
        finally:
            _wipe(other_inst_id)
    finally:
        _wipe(s["inst"])


def test_revoke_flow_and_not_found():
    s = _scaffold("rev")
    try:
        r = client.get(f"/reports/student/{s['s1_id']}/progress.pdf", headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 200
        code = _latest_code()
        assert client.get(f"/public/verify/{code}").json()["status"] == "valid"
        assert client.post(f"/issued-documents/{code}/revoke", headers=_auth(s["tok"]["s1"])).status_code == 403
        r = client.post(f"/issued-documents/{code}/revoke", headers=_auth(s["tok"]["admin"]))
        assert r.status_code == 200 and r.json()["revoked"] is True
        assert client.get(f"/public/verify/{code}").json()["status"] == "revoked"
        assert client.get("/public/verify/ZZZZ999999").json()["status"] == "not_found"
        assert client.post("/issued-documents/ZZZZ999999/revoke", headers=_auth(s["tok"]["admin"])).status_code == 404
    finally:
        _wipe(s["inst"])
