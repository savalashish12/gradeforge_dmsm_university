"""Phase 10 gate: daily-key attendance (key service, lifecycle, guards, visibility)."""
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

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
from app.services.attendance_key import generate_key, hash_key, verify_key

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _register(institution_id: str, who: str, role: str) -> str:
    email = f"{who}-{SUFFIX}@x.test"
    r = client.post(
        "/auth/register",
        json={
            "institution_id": institution_id,
            "name": who,
            "email": email,
            "password": "secret123",
            "role": role,
        },
    )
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
    return client.post("/auth/login", json={"email": email, "password": "secret123"}).json()[
        "access_token"
    ]


def _auth(token: str):
    return {"Authorization": f"Bearer {token}"}


def _uid(token: str) -> str:
    return client.get("/auth/me", headers=_auth(token)).json()["id"]


def _scaffold(tag: str) -> dict:
    """Institution + users + class (dept/course/year/sem/divA/divB/subject),
    teacher assigned to (subject, divA), students enrolled in divA / divB."""
    db = SessionLocal()
    try:
        inst = Institution(name=f"att-{tag}-{SUFFIX}")
        db.add(inst)
        db.commit()
        dept = Department(institution_id=inst.id, name="Dept", code="D")
        db.add(dept)
        db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, year])
        db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1)
        db.add(sem)
        db.commit()
        div_a = Division(semester_id=sem.id, name="A")
        div_b = Division(semester_id=sem.id, name="B")
        subj = Subject(semester_id=sem.id, department_id=dept.id, name="Physics", code="PH")
        db.add_all([div_a, div_b, subj])
        db.commit()
        ids = {
            "institution_id": inst.id,
            "semester_id": sem.id,
            "div_a": div_a.id,
            "div_b": div_b.id,
            "subject_id": subj.id,
        }
    finally:
        db.close()

    hod = _register(ids["institution_id"], f"{tag}-hod", "hod")
    teacher_tok = _register(ids["institution_id"], f"{tag}-teacher", "instructor")
    teacher2_tok = _register(ids["institution_id"], f"{tag}-teacher2", "instructor")
    sa_tok = _register(ids["institution_id"], f"{tag}-studA", "student")
    sb_tok = _register(ids["institution_id"], f"{tag}-studB", "student")
    ids.update({
        "hod": hod,
        "teacher": teacher_tok,
        "teacher2": teacher2_tok,
        "stud_a": sa_tok,
        "stud_b": sb_tok,
        "teacher_id": _uid(teacher_tok),
        "stud_a_id": _uid(sa_tok),
        "stud_b_id": _uid(sb_tok),
    })
    # assignment + enrollments through the real API
    r = client.post("/institute/teacher-subjects",
                    json={"user_id": ids["teacher_id"], "subject_id": ids["subject_id"],
                          "division_id": ids["div_a"]}, headers=_auth(hod))
    assert r.status_code == 201, r.text
    for tok, uid, div in ((sa_tok, ids["stud_a_id"], ids["div_a"]),
                          (sb_tok, ids["stud_b_id"], ids["div_b"])):
        r = client.post("/institute/student-enrollments",
                        json={"user_id": uid, "semester_id": ids["semester_id"],
                              "division_id": div}, headers=_auth(hod))
        assert r.status_code == 201, r.text
    return ids


def _start(s: dict, session_id: str, token: str, validity: int = 5) -> dict:
    r = client.post(f"/attendance/sessions/{session_id}/start",
                    json={"validity_minutes": validity}, headers=_auth(token))
    assert r.status_code == 200, r.text
    body = r.json()
    assert "key" in body and len(body["key"]) == 6
    return body


def _create(s: dict, token: str, stype: str = "ENTRY") -> dict:
    r = client.post("/attendance/sessions",
                    json={"subject_id": s["subject_id"], "division_id": s["div_a"],
                          "session_type": stype, "validity_minutes": 5},
                    headers=_auth(token))
    assert r.status_code == 201, r.text
    return r.json()


def _cleanup(inst_ids):
    db = SessionLocal()
    try:
        ids = [i for i in inst_ids if i]
        if not ids:
            return
        sess_ids = [x.id for x in db.query(AttendanceSession)
                    .filter(AttendanceSession.institution_id.in_(ids)).all()]
        if sess_ids:
            db.query(AttendanceRecord).filter(
                AttendanceRecord.session_id.in_(sess_ids)).delete(synchronize_session=False)
        db.query(AttendanceRecord).filter(
            AttendanceRecord.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(AttendanceSession).filter(
            AttendanceSession.institution_id.in_(ids)).delete(synchronize_session=False)
        sem_ids = [x.id for x in db.query(Semester).join(Course).filter(
            Course.institution_id.in_(ids)).all()]
        if sem_ids:
            db.query(StudentEnrollment).filter(
                StudentEnrollment.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(TeacherSubject).filter(
                TeacherSubject.division_id.in_(
                    [d.id for d in db.query(Division).filter(
                        Division.semester_id.in_(sem_ids)).all()]
                )).delete(synchronize_session=False)
            db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).delete(
                synchronize_session=False)
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(
                synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(
                synchronize_session=False)
        db.query(AcademicYear).filter(AcademicYear.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(Course).filter(Course.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(User).filter(User.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(Department).filter(Department.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_(ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


# ---------------------------------------------------------------------------
# key service unit checks
# ---------------------------------------------------------------------------


def test_key_generate_hash_verify():
    k = generate_key()
    assert re.fullmatch(r"[A-Z0-9]{6}", k)
    assert len({generate_key() for _ in range(20)}) > 1  # random
    h = hash_key(k)
    assert len(h) == 64 and h != k  # hash stored, never plaintext
    assert verify_key(k, h)
    assert verify_key(k.lower(), h)  # case-insensitive entry
    assert not verify_key("WRONG1", h)
    assert not verify_key("", h)
    assert not verify_key(k, "")


# ---------------------------------------------------------------------------
# lifecycle: create -> start(key once) -> mark -> duplicate/wrong-key guards
# ---------------------------------------------------------------------------


def test_session_lifecycle_and_mark_guards():
    s = _scaffold("life")
    try:
        created = _create(s, s["teacher"])
        assert created["is_active"] is False
        assert "key" not in created  # no key before start

        started = _start(s, created["id"], s["teacher"])
        key = started["key"]
        assert started["is_active"] is True

        # hash stored, plaintext never persisted
        db = SessionLocal()
        try:
            row = db.get(AttendanceSession, created["id"])
            assert row.key_hash and row.key_hash != key
        finally:
            db.close()

        # happy path: enrolled student marks with key
        m = client.post("/attendance/mark",
                        json={"session_id": created["id"], "key": key},
                        headers=_auth(s["stud_a"]))
        assert m.status_code == 201, m.text
        assert m.json()["status"] == "PRESENT"

        # duplicate rejects
        assert client.post("/attendance/mark",
                           json={"session_id": created["id"], "key": key},
                           headers=_auth(s["stud_a"])).status_code == 409
        # wrong key rejects
        assert client.post("/attendance/mark",
                           json={"session_id": created["id"], "key": "ZZZZZZ"},
                           headers=_auth(s["stud_a"])).status_code == 400
        # unauthenticated rejects
        assert client.post("/attendance/mark",
                           json={"session_id": created["id"], "key": key}).status_code == 401

        # status shows counts
        st = client.get(f"/attendance/sessions/{created['id']}/status",
                        headers=_auth(s["teacher"])).json()
        assert st["marked_count"] == 1 and st["present_count"] == 1
        assert len(st["records"]) == 1
    finally:
        _cleanup([s["institution_id"]])


def test_expired_key_rejects_and_deactivates():
    s = _scaffold("exp")
    try:
        created = _create(s, s["teacher"])
        started = _start(s, created["id"], s["teacher"])
        # force expiry
        db = SessionLocal()
        try:
            row = db.get(AttendanceSession, created["id"])
            row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()
        finally:
            db.close()

        r = client.post("/attendance/mark",
                        json={"session_id": created["id"], "key": started["key"]},
                        headers=_auth(s["stud_a"]))
        assert r.status_code == 400 and "expired" in r.text.lower()

        db = SessionLocal()
        try:
            assert db.get(AttendanceSession, created["id"]).is_active is False
        finally:
            db.close()
    finally:
        _cleanup([s["institution_id"]])


def test_wrong_division_rejects():
    s = _scaffold("div")
    try:
        created = _create(s, s["teacher"])
        started = _start(s, created["id"], s["teacher"])
        # student enrolled in div B marks div-A session
        r = client.post("/attendance/mark",
                        json={"session_id": created["id"], "key": started["key"]},
                        headers=_auth(s["stud_b"]))
        assert r.status_code == 403, r.text
    finally:
        _cleanup([s["institution_id"]])


def test_unassigned_teacher_and_student_cannot_manage():
    s = _scaffold("guards")
    try:
        # teacher2 has no assignment -> create forbidden
        assert client.post("/attendance/sessions",
                           json={"subject_id": s["subject_id"], "division_id": s["div_a"]},
                           headers=_auth(s["teacher2"])).status_code == 403
        # student -> create forbidden
        assert client.post("/attendance/sessions",
                           json={"subject_id": s["subject_id"], "division_id": s["div_a"]},
                           headers=_auth(s["stud_a"])).status_code == 403
        # duplicate session for same class/day/type -> 409
        assert _create(s, s["teacher"])["id"]
        assert client.post("/attendance/sessions",
                           json={"subject_id": s["subject_id"], "division_id": s["div_a"]},
                           headers=_auth(s["teacher"])).status_code == 409
        # unauthenticated start -> 401
        assert client.post("/attendance/sessions/x/start").status_code == 401
    finally:
        _cleanup([s["institution_id"]])


def test_teacher_marks_absent_without_key():
    s = _scaffold("abs")
    try:
        created = _create(s, s["teacher"], stype="EXIT")
        _start(s, created["id"], s["teacher"])
        r = client.post("/attendance/mark",
                        json={"session_id": created["id"], "user_id": s["stud_a_id"],
                              "status": "ABSENT"},
                        headers=_auth(s["teacher"]))
        assert r.status_code == 201, r.text
        assert r.json()["status"] == "ABSENT"
        # students cannot mark each other
        r2 = client.post("/attendance/mark",
                         json={"session_id": created["id"], "user_id": s["stud_a_id"]},
                         headers=_auth(s["stud_b"]))
        assert r2.status_code == 403
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# visibility: own vs class + cross-institution isolation
# ---------------------------------------------------------------------------


def test_own_vs_class_visibility():
    s = _scaffold("vis")
    try:
        created = _create(s, s["teacher"])
        started = _start(s, created["id"], s["teacher"])
        client.post("/attendance/mark",
                    json={"session_id": created["id"], "key": started["key"]},
                    headers=_auth(s["stud_a"]))

        # student status: own mark only, no roster
        mine = client.get(f"/attendance/sessions/{created['id']}/status",
                          headers=_auth(s["stud_a"])).json()
        assert mine["my_status"] == "PRESENT"
        assert "records" not in mine

        # other student: no mark, still no roster
        other = client.get(f"/attendance/sessions/{created['id']}/status",
                           headers=_auth(s["stud_b"])).json()
        assert other["my_status"] is None and "records" not in other

        # teacher: full roster
        full = client.get(f"/attendance/sessions/{created['id']}/status",
                          headers=_auth(s["teacher"])).json()
        assert len(full["records"]) == 1

        # history: student sees only own; teacher sees class
        assert len(client.get("/attendance/history",
                              headers=_auth(s["stud_a"])).json()) == 1
        assert client.get("/attendance/history", headers=_auth(s["stud_b"])).json() == []
        assert len(client.get("/attendance/history",
                              headers=_auth(s["teacher"])).json()) == 1

        # my-own + today
        assert len(client.get("/attendance/my-own",
                              headers=_auth(s["stud_a"])).json()) == 1
        today = client.get("/attendance/today", headers=_auth(s["stud_a"])).json()
        assert any(t["id"] == created["id"] and t["my_status"] == "PRESENT" for t in today)
        today_t = client.get("/attendance/today", headers=_auth(s["teacher"])).json()
        assert any(t["id"] == created["id"] for t in today_t)
        # unassigned teacher sees nothing today
        assert client.get("/attendance/today", headers=_auth(s["teacher2"])).json() == []
    finally:
        _cleanup([s["institution_id"]])


def test_cross_institution_isolation():
    s1, s2 = _scaffold("isoA"), _scaffold("isoB")
    try:
        created = _create(s1, s1["teacher"])
        # other institution's teacher cannot touch it
        assert client.post(f"/attendance/sessions/{created['id']}/start",
                           headers=_auth(s2["teacher"])).status_code == 403
        assert client.get(f"/attendance/sessions/{created['id']}/status",
                          headers=_auth(s2["teacher"])).status_code == 403
        # ... nor see it in today/history
        assert all(t["id"] != created["id"]
                   for t in client.get("/attendance/today", headers=_auth(s2["teacher"])).json())
        assert client.get("/attendance/history", headers=_auth(s2["stud_a"])).json() == []
    finally:
        _cleanup([s1["institution_id"], s2["institution_id"]])
