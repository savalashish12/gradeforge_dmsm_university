"""P5 gate: eligibility criteria/reasons, apply guards, resume, bulk/export/placement/stats."""
import shutil
import uuid
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    AttendanceRecord,
    AttendanceSession,
    Company,
    Course,
    Department,
    Division,
    DriveApplication,
    Institution,
    Mark,
    MarkComponent,
    Notification,
    Placement,
    PlacementDrive,
    PlacementProfile,
    ResultPublication,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)
from app.services.placement import eligibility

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_user(db, inst_id, who, role, dept_id=None):
    u = User(
        institution_id=inst_id, name=who.title(), email=f"{who}-{SUFFIX}@x.test",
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
        inst = Institution(name=f"p5-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="Dept", code="D"); db.add(dept); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC", wing="ug", term_type="semester", duration_years=3)
        jcourse = Course(institution_id=inst.id, department_id=dept.id, name="HSC", code="HSC", wing="junior", term_type="annual", duration_years=2)
        year = AcademicYear(institution_id=inst.id, name="2026-27", start_date=date(2026, 6, 1), end_date=date(2027, 4, 30), is_current=True)
        db.add_all([course, jcourse, year]); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 8", number=8); db.add(sem); db.commit()
        jsem = Semester(academic_year_id=year.id, course_id=jcourse.id, name="Annual", number=1); db.add(jsem); db.commit()
        div = Division(semester_id=sem.id, name="A"); jdiv = Division(semester_id=jsem.id, name="J")
        sub_a = Subject(semester_id=sem.id, name="SubA", code="A", credits=4)
        sub_b = Subject(semester_id=sem.id, name="SubB", code="B", credits=2)
        jsub = Subject(semester_id=jsem.id, name="JrSub", code="JR", credits=4)
        db.add_all([div, jdiv, sub_a, sub_b, jsub]); db.commit()

        teacher = _mk_user(db, inst.id, f"{tag}-teacher", "instructor", dept_id=dept.id)
        tp = _mk_user(db, inst.id, f"{tag}-tp", "tp_officer")
        stu_a = _mk_user(db, inst.id, f"{tag}-aaa", "student")
        stu_b = _mk_user(db, inst.id, f"{tag}-bbb", "student")
        stu_j = _mk_user(db, inst.id, f"{tag}-jjj", "student")
        for subj in (sub_a, sub_b):
            db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=subj.id, division_id=div.id))
        for stu in (stu_a, stu_b):
            db.add(StudentEnrollment(institution_id=inst.id, user_id=stu.id, semester_id=sem.id, division_id=div.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=stu_j.id, semester_id=jsem.id, division_id=jdiv.id))

        marks_a = {sub_a.id: 80, sub_b.id: 50}
        marks_b = {sub_a.id: 30, sub_b.id: 80}
        for subj in (sub_a, sub_b):
            comp = MarkComponent(institution_id=inst.id, subject_id=subj.id, name="Exam", max_marks=100, weight_pct=100, component_type="external")
            db.add(comp); db.flush()
            db.add(Mark(institution_id=inst.id, component_id=comp.id, user_id=stu_a.id, marks_obtained=marks_a[subj.id], recorded_by=teacher.id))
            db.add(Mark(institution_id=inst.id, component_id=comp.id, user_id=stu_b.id, marks_obtained=marks_b[subj.id], recorded_by=teacher.id))
            db.add(ResultPublication(institution_id=inst.id, subject_id=subj.id, division_id=div.id, published_by=teacher.id))

        for i in range(10):
            sess = AttendanceSession(institution_id=inst.id, subject_id=sub_a.id, division_id=div.id,
                                     created_by=teacher.id, session_type="ENTRY", session_date=date(2026, 1, i + 1))
            db.add(sess); db.flush()
            if i < 9:
                db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=stu_a.id, status="PRESENT"))
            if i < 5:
                db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=stu_b.id, status="PRESENT"))
        db.commit()
        return {
            "inst": inst.id,
            "tok": {"tp": _login(tp), "a": _login(stu_a), "b": _login(stu_b), "j": _login(stu_j)},
            "a_id": stu_a.id, "b_id": stu_b.id, "j_id": stu_j.id,
            "a_email": stu_a.email, "b_email": stu_b.email,
        }
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        resumes = [p.resume_path for p in db.query(PlacementProfile).filter_by(institution_id=inst_id).all() if p.resume_path]
        db.query(Placement).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(DriveApplication).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(PlacementDrive).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(PlacementProfile).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Company).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(ResultPublication).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Mark).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(MarkComponent).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sess_ids = [s.id for s in db.query(AttendanceSession).filter_by(institution_id=inst_id).all()]
        if sess_ids:
            db.query(AttendanceRecord).filter(AttendanceRecord.session_id.in_(sess_ids)).delete(synchronize_session=False)
            db.query(AttendanceSession).filter(AttendanceSession.id.in_(sess_ids)).delete(synchronize_session=False)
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
        for path in resumes:
            parent = Path(path).parent
            if Path(path).is_absolute():
                shutil.rmtree(parent, ignore_errors=True)
    finally:
        db.close()


def _company_drive(s, criteria, deadline="2027-01-31", status="open"):
    r = client.post("/placement/companies", json={"name": f"Co-{uuid.uuid4().hex[:6]}"}, headers=_auth(s["tok"]["tp"]))
    assert r.status_code == 201, r.text
    cid = r.json()["id"]
    r = client.post("/placement/drives", json={
        "company_id": cid, "title": "Drive", "status": status, "criteria": criteria,
        "apply_deadline": deadline, "package_min_lpa": 6, "package_max_lpa": 9,
    }, headers=_auth(s["tok"]["tp"]))
    assert r.status_code == 201, r.text
    return r.json()


def test_eligibility_criteria_and_reasons():
    s = _scaffold("elig")
    try:
        drive = _company_drive(s, {"allowed_wings": ["ug", "pg"], "min_cgpa": 7.0, "max_backlogs": 0, "min_attendance_pct": 75, "batch_year": 2027})
        db = SessionLocal()
        try:
            d_obj = db.get(PlacementDrive, drive["id"])
            a = eligibility(db, db.get(User, s["a_id"]), d_obj)
            b = eligibility(db, db.get(User, s["b_id"]), d_obj)
            j = eligibility(db, db.get(User, s["j_id"]), d_obj)
        finally:
            db.close()
        assert a["eligible"] is True and a["cgpa"] == 8.0
        assert b["eligible"] is False
        joined = " | ".join(b["reasons"])
        assert "CGPA" in joined and "backlog" in joined and "Attendance" in joined
        assert j["eligible"] is False and any("Junior" in r for r in j["reasons"])

        r = client.get(f"/placement/drives/{drive['id']}/eligible", headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 200
        assert any(e["student_id"] == s["a_id"] for e in r.json()["eligible"])
        assert any(e["student_id"] == s["b_id"] for e in r.json()["ineligible"])
        assert client.get(f"/placement/drives/{drive['id']}/eligible", headers=_auth(s["tok"]["a"])).status_code == 403
    finally:
        _wipe(s["inst"])


def test_apply_guards_profile_and_resume():
    s = _scaffold("apply")
    try:
        drive = _company_drive(s, {"min_cgpa": 7.0})
        r = client.post(f"/placement/drives/{drive['id']}/apply", headers=_auth(s["tok"]["a"]))
        assert r.status_code == 201, r.text
        r = client.post(f"/placement/drives/{drive['id']}/apply", headers=_auth(s["tok"]["a"]))
        assert r.status_code == 409
        r = client.post(f"/placement/drives/{drive['id']}/apply", headers=_auth(s["tok"]["b"]))
        assert r.status_code == 400 and "CGPA" in r.json()["detail"]
        past = _company_drive(s, {}, deadline="2026-01-01")
        r = client.post(f"/placement/drives/{past['id']}/apply", headers=_auth(s["tok"]["a"]))
        assert r.status_code == 400 and "deadline" in r.json()["detail"]

        rows = client.get("/placement/my-applications", headers=_auth(s["tok"]["b"])).json()
        assert all(row["student_id"] == s["b_id"] for row in rows)

        r = client.put("/placement/profile", json={"skills": "Python, SQL", "status": "registered"}, headers=_auth(s["tok"]["a"]))
        assert r.status_code == 200 and r.json()["skills"] == "Python, SQL"
        pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"
        r = client.post("/placement/profile/resume", files={"file": ("r.pdf", pdf, "application/pdf")}, headers=_auth(s["tok"]["a"]))
        assert r.status_code == 200, r.text
        r = client.post("/placement/profile/resume", files={"file": ("r.txt", b"hello", "text/plain")}, headers=_auth(s["tok"]["a"]))
        assert r.status_code == 400
    finally:
        _wipe(s["inst"])


def test_bulk_export_placement_and_stats():
    s = _scaffold("ops")
    try:
        drive = _company_drive(s, {"min_cgpa": 7.0})
        r = client.post(f"/placement/drives/{drive['id']}/apply", headers=_auth(s["tok"]["a"]))
        assert r.status_code == 201
        app_id = r.json()["id"]

        r = client.post(f"/placement/drives/{drive['id']}/applications/bulk",
                        json={"application_ids": [app_id], "status": "shortlisted"}, headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 200 and r.json()["updated_count"] == 1
        db = SessionLocal()
        try:
            assert db.query(Notification).filter_by(user_id=s["a_id"]).count() >= 1
        finally:
            db.close()

        r = client.get(f"/placement/drives/{drive['id']}/applications/export?status=shortlisted&format=csv", headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 200 and s["a_email"] in r.text and s["b_email"] not in r.text
        r = client.get(f"/placement/drives/{drive['id']}/applications/export?status=shortlisted&format=xlsx", headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 200 and r.content[:2] == b"PK"

        r = client.post(f"/placement/applications/{app_id}/placement", json={"package_lpa": 9.0, "joined": True}, headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 201, r.text
        r = client.get("/placement/stats", headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 200
        st = r.json()
        assert st["total_placements"] == 1 and st["highest_package_lpa"] == 9.0 and st["average_package_lpa"] == 9.0
        assert st["placed_percent"] == 100.0
        assert list(st["company_wise"].values()) == [1]
        assert client.get("/placement/stats", headers=_auth(s["tok"]["a"])).status_code == 403
    finally:
        _wipe(s["inst"])
