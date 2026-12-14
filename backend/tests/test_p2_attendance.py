"""P2 gate: QR attendance (happy path, windows, tamper, manual, suspicious, export, key intact)."""
import uuid

from fastapi.testclient import TestClient

from app.api.attendance import _qr_token, _qr_window
from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    AttendanceRecord,
    AttendanceSession,
    Course,
    Department,
    Division,
    Institution,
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


def _mk_user(db, inst_id, who, role, roll=None):
    u = User(
        institution_id=inst_id, name=who, email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, roll_number=roll,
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
        inst = Institution(name=f"p2-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="Dept", code="D"); db.add(dept); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC", wing="ug", term_type="semester")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, year]); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1); db.add(sem); db.commit()
        div_a = Division(semester_id=sem.id, name="A"); div_b = Division(semester_id=sem.id, name="B")
        subj = Subject(semester_id=sem.id, name="Physics", code="PH")
        db.add_all([div_a, div_b, subj]); db.commit()
        teacher = _mk_user(db, inst.id, f"{tag}-teacher", "instructor")
        students = [_mk_user(db, inst.id, f"{tag}-s{i}", "student", roll=f"R{i}") for i in (1, 2, 3, 4)]
        other = _mk_user(db, inst.id, f"{tag}-other", "student", roll="R9")
        db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=subj.id, division_id=div_a.id))
        for stu in students:
            db.add(StudentEnrollment(institution_id=inst.id, user_id=stu.id, semester_id=sem.id, division_id=div_a.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=other.id, semester_id=sem.id, division_id=div_b.id))
        db.commit()
        return {
            "inst": inst.id, "subject": subj.id, "div_a": div_a.id,
            "teacher": _login(teacher), "teacher_id": teacher.id,
            "students": {s.name.rsplit("-", 1)[-1]: (_login(s), s.id) for s in students},
            "other": (_login(other), other.id),
        }
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        db.query(AttendanceRecord).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(AttendanceSession).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(StudentEnrollment).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(TeacherSubject).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sem_ids = [s.id for s in db.query(Semester).join(Course).filter(Course.institution_id == inst_id).all()]
        if sem_ids:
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


def _session(s):
    r = client.post("/attendance/sessions", json={"subject_id": s["subject"], "division_id": s["div_a"], "mode": "both"}, headers=_auth(s["teacher"]))
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    r = client.post(f"/attendance/sessions/{sid}/start", json={}, headers=_auth(s["teacher"]))
    assert r.status_code == 200, r.text
    return sid, r.json()["key"]


def test_qr_happy_previous_window_duplicate_and_key_intact():
    s = _scaffold("happy")
    try:
        sid, key = _session(s)
        tok = client.get(f"/attendance/sessions/{sid}/qr", headers=_auth(s["teacher"]))
        assert tok.status_code == 200 and tok.json()["token"] and tok.json()["expires_in"] <= 20
        t1, _ = s["students"]["s1"]
        r = client.post("/attendance/mark-qr", json={"token": tok.json()["token"], "device_hash": "d1"}, headers=_auth(t1))
        assert r.status_code == 201 and r.json()["method"] == "qr"
        r = client.post("/attendance/mark-qr", json={"token": tok.json()["token"]}, headers=_auth(t1))
        assert r.status_code == 409
        prev = _qr_token(sid, _qr_window() - 1)
        t2, _ = s["students"]["s2"]
        r = client.post("/attendance/mark-qr", json={"token": prev}, headers=_auth(t2))
        assert r.status_code == 201
        t3, id3 = s["students"]["s3"]
        r = client.post("/attendance/mark", json={"session_id": sid, "key": key}, headers=_auth(t3))
        assert r.status_code == 201
        db = SessionLocal()
        try:
            rec = db.query(AttendanceRecord).filter_by(session_id=sid, user_id=id3).first()
            assert rec.method == "key"
        finally:
            db.close()
    finally:
        _wipe(s["inst"])


def test_qr_rejections():
    s = _scaffold("reject")
    try:
        sid, _key = _session(s)
        t1, _ = s["students"]["s1"]
        expired = _qr_token(sid, _qr_window() - 2)
        r = client.post("/attendance/mark-qr", json={"token": expired}, headers=_auth(t1))
        assert r.status_code == 400 and "expired" in r.json()["detail"]
        good = _qr_token(sid)
        tampered = good[:-1] + ("0" if good[-1] != "0" else "1")
        r = client.post("/attendance/mark-qr", json={"token": tampered}, headers=_auth(t1))
        assert r.status_code == 400
        otok, _ = s["other"]
        r = client.post("/attendance/mark-qr", json={"token": good}, headers=_auth(otok))
        assert r.status_code == 403
    finally:
        _wipe(s["inst"])


def test_manual_suspicious_and_export():
    s = _scaffold("man")
    try:
        sid, _key = _session(s)
        token = _qr_token(sid)
        for name in ("s1", "s2", "s3"):
            tok, _ = s["students"][name]
            r = client.post("/attendance/mark-qr", json={"token": token, "device_hash": "shared-dev"}, headers=_auth(tok))
            assert r.status_code == 201, r.text
        r = client.get(f"/attendance/sessions/{sid}/suspicious", headers=_auth(s["teacher"]))
        assert r.status_code == 200
        flagged = r.json()["suspicious"]
        assert flagged and flagged[0]["device_hash"] == "shared-dev" and flagged[0]["count"] == 3

        _t4, id4 = s["students"]["s4"]
        r = client.post(f"/attendance/sessions/{sid}/manual", json={"user_id": id4, "reason": ""}, headers=_auth(s["teacher"]))
        assert r.status_code == 400
        r = client.post(f"/attendance/sessions/{sid}/manual", json={"user_id": id4, "reason": "late entry verified"}, headers=_auth(s["teacher"]))
        assert r.status_code == 201 and r.json()["method"] == "manual"
        db = SessionLocal()
        try:
            rec = db.query(AttendanceRecord).filter_by(session_id=sid, user_id=id4).first()
            assert rec.reason == "late entry verified"
        finally:
            db.close()

        r = client.get(f"/attendance/subject/{s['subject']}/export.csv", headers=_auth(s["teacher"]))
        assert r.status_code == 200 and "text/csv" in r.headers["content-type"]
        assert "roll_no" in r.text and "R1" in r.text
    finally:
        _wipe(s["inst"])
