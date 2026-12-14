"""P8 backend gate: public catalog, student subjects, HOD teachers scope, audit log, teacher alerts scope."""
import uuid
from datetime import date

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    AlertLog,
    AttendanceRecord,
    AttendanceSession,
    AuditLog,
    Course,
    Department,
    Division,
    Institution,
    Mark,
    MarkComponent,
    ResultPublication,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)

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
        inst = Institution(name=f"p8-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="UG", code="UG"); db.add(dept); db.commit()
        dept2 = Department(institution_id=inst.id, name="Other", code="OT"); db.add(dept2); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC", wing="ug", term_type="semester")
        course2 = Course(institution_id=inst.id, department_id=dept2.id, name="BCom", code="BCOM", wing="ug", term_type="semester")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, course2, year]); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1); db.add(sem); db.commit()
        div = Division(semester_id=sem.id, name="A")
        pub = Subject(semester_id=sem.id, name="PubSub", code="PUB", credits=4)
        hid = Subject(semester_id=sem.id, name="HiddenSub", code="HID", credits=4)
        db.add_all([div, pub, hid]); db.commit()

        admin = _mk_user(db, inst.id, f"{tag}-admin", "admin")
        hod = _mk_user(db, inst.id, f"{tag}-hod", "hod", dept_id=dept.id)
        teacher = _mk_user(db, inst.id, f"{tag}-teacher", "instructor", dept_id=dept.id)
        teacher_other = _mk_user(db, inst.id, f"{tag}-teacher2", "instructor", dept_id=dept2.id)
        student = _mk_user(db, inst.id, f"{tag}-student", "student")
        db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=pub.id, division_id=div.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=student.id, semester_id=sem.id, division_id=div.id))
        for subj, marks in ((pub, 80), (hid, 90)):
            comp = MarkComponent(institution_id=inst.id, subject_id=subj.id, name="Exam", max_marks=100, weight_pct=100, component_type="external")
            db.add(comp); db.flush()
            db.add(Mark(institution_id=inst.id, component_id=comp.id, user_id=student.id, marks_obtained=marks, recorded_by=teacher.id))
        sess = AttendanceSession(institution_id=inst.id, subject_id=pub.id, division_id=div.id,
                                 created_by=teacher.id, session_type="ENTRY", session_date=date(2026, 1, 1))
        db.add(sess); db.flush()
        db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=student.id, status="PRESENT"))
        db.add(AlertLog(institution_id=inst.id, student_id=student.id, alert_type="low_attendance",
                        period_key="2026-W50", channel="inapp", status="dry_run", detail={}))
        db.commit()
        tok = {"admin": _login(admin), "hod": _login(hod), "teacher": _login(teacher),
               "teacher_other": _login(teacher_other), "student": _login(student)}
        return {"inst": inst.id, "tok": tok, "pub": pub.id, "hid": hid.id, "div": div.id,
                "student_id": student.id, "teacher_id": teacher.id, "teacher_other_id": teacher_other.id}
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        db.query(AuditLog).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(AlertLog).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(ResultPublication).filter_by(institution_id=inst_id).delete(synchronize_session=False)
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
    finally:
        db.close()


def test_public_catalog_no_auth():
    r = client.get("/public/catalog")
    assert r.status_code == 200
    j = r.json()
    assert "university" in j and "departments" in j and "programmes" in j


def test_student_subjects_published_flag_and_audit_on_publish():
    s = _scaffold("subs")
    try:
        r = client.get("/marks/mine/subjects", headers=_auth(s["tok"]["student"]))
        assert r.status_code == 200, r.text
        by_id = {x["subject_id"]: x for x in r.json()["subjects"]}
        assert by_id[s["pub"]]["published"] is False  # not yet published
        assert by_id[s["hid"]]["published"] is False

        r = client.post("/marks/publish", json={"subject_id": s["pub"], "division_id": s["div"]}, headers=_auth(s["tok"]["teacher"]))
        assert r.status_code == 201, r.text
        r = client.get("/marks/mine/subjects", headers=_auth(s["tok"]["student"]))
        by_id = {x["subject_id"]: x for x in r.json()["subjects"]}
        assert by_id[s["pub"]]["published"] is True and by_id[s["pub"]]["pct"] == 80.0

        rows = client.get("/audit/log?action=marks_publish", headers=_auth(s["tok"]["admin"])).json()
        assert any(x["target_id"] for x in rows)
        assert client.get("/audit/log", headers=_auth(s["tok"]["teacher"])).status_code == 403
    finally:
        _wipe(s["inst"])


def test_hod_teachers_scope_and_teacher_alerts_scope():
    s = _scaffold("scope")
    try:
        rows = client.get("/institute/teachers", headers=_auth(s["tok"]["hod"])).json()
        ids = {t["id"] for t in rows}
        assert s["teacher_id"] in ids and s["teacher_other_id"] not in ids

        rows = client.get("/alerts/log", headers=_auth(s["tok"]["teacher"])).json()
        assert any(x["student_id"] == s["student_id"] for x in rows)
        rows2 = client.get("/alerts/log", headers=_auth(s["tok"]["teacher_other"])).json()
        assert rows2 == []
    finally:
        _wipe(s["inst"])
