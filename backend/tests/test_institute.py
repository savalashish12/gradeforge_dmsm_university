"""Phase 9 gate: institute hierarchy CRUD + role scoping (admin/HOD/teacher)."""
import uuid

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
    ResultPublication,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


# ---------------------------------------------------------------------------
# fixtures / helpers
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


def _scaffold(user: str) -> dict:
    """Create an Institution + two Departments; return their ids."""
    db = SessionLocal()
    try:
        inst = Institution(name=f"{user}-inst-{SUFFIX}")
        db.add(inst)
        db.commit()
        dept_a = Department(institution_id=inst.id, name="DeptA", code="A")
        dept_b = Department(institution_id=inst.id, name="DeptB", code="B")
        db.add_all([dept_a, dept_b])
        db.commit()
        return {"institution_id": inst.id, "dept_a": dept_a.id, "dept_b": dept_b.id}
    finally:
        db.close()


def _cleanup(inst_ids):
    """FK-safe wipe of anything created by these tests (hierarchy is test-only)."""
    db = SessionLocal()
    try:
        ids = [i for i in inst_ids if i]
        if not ids:
            return
        db.query(ResultPublication).filter(ResultPublication.institution_id.in_(ids)).delete(synchronize_session=False)
        sess_ids = [s.id for s in db.query(AttendanceSession).filter(AttendanceSession.institution_id.in_(ids)).all()]
        if sess_ids:
            db.query(AttendanceRecord).filter(AttendanceRecord.session_id.in_(sess_ids)).delete(synchronize_session=False)
            db.query(AttendanceSession).filter(AttendanceSession.id.in_(sess_ids)).delete(synchronize_session=False)
        db.query(StudentEnrollment).filter(StudentEnrollment.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(TeacherSubject).filter(TeacherSubject.institution_id.in_(ids)).delete(synchronize_session=False)
        sem_ids = [s.id for s in db.query(Semester).join(Course).filter(Course.institution_id.in_(ids)).all()]
        sub_ids = [s.id for s in db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).all()] if sem_ids else []
        div_ids = [d.id for d in db.query(Division).filter(Division.semester_id.in_(sem_ids)).all()] if sem_ids else []
        db.query(StudentEnrollment).filter(StudentEnrollment.semester_id.in_(sem_ids)).delete(
            synchronize_session=False
        )
        db.query(TeacherSubject).filter(TeacherSubject.subject_id.in_(sub_ids)).delete(
            synchronize_session=False
        )
        db.query(TeacherSubject).filter(TeacherSubject.division_id.in_(div_ids)).delete(
            synchronize_session=False
        )
        db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(AcademicYear).filter(AcademicYear.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(Course).filter(Course.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(User).filter(User.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(Department).filter(Department.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_(ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


# ---------------------------------------------------------------------------
# department CRUD + isolation
# ---------------------------------------------------------------------------


def test_department_crud_and_institution_isolation():
    s1, s2 = _scaffold("iso1"), _scaffold("iso2")
    try:
        ta = _register(s1["institution_id"], "ta", "hod")
        tb = _register(s2["institution_id"], "tb", "hod")

        # ta creates a department in its institution
        r = client.post("/institute/departments", json={"name": "CS-A", "code": "CS"},
                        headers=_auth(ta))
        assert r.status_code == 201
        cs_a = r.json()["id"]

        # ta's list shows seeded + new
        ids = [d["id"] for d in client.get("/institute/departments", headers=_auth(ta)).json()]
        assert s1["dept_a"] in ids and cs_a in ids

        # tb cannot see any of A's departments
        tb_list = client.get("/institute/departments", headers=_auth(tb)).json()
        assert all(d["id"] not in ids for d in tb_list)

        # cross-institution read forbidden
        assert client.get(f"/institute/departments/{s1['dept_a']}", headers=_auth(tb)).status_code == 403
        assert client.get(f"/institute/departments/{s1['dept_a']}", headers=_auth(ta)).status_code == 200

        # update + delete
        upd = client.put(f"/institute/departments/{cs_a}", json={"name": "CS-B", "code": "CS"},
                         headers=_auth(ta))
        assert upd.status_code == 200 and upd.json()["name"] == "CS-B"
        assert client.delete(f"/institute/departments/{cs_a}", headers=_auth(ta)).status_code == 204
    finally:
        _cleanup([s1["institution_id"], s2["institution_id"]])


# ---------------------------------------------------------------------------
# HOD scope: manages own department only
# ---------------------------------------------------------------------------


def test_hod_can_manage_own_department_only():
    s = _scaffold("hod0")
    try:
        hod = _register(s["institution_id"], "hod0", "hod")
        # Admin would assign the HOD's department scope:
        db = SessionLocal()
        try:
            u = db.query(User).filter_by(email=f"hod0-{SUFFIX}@x.test").first()
            u.department_id = s["dept_a"]
            db.commit()
        finally:
            db.close()

        assert client.put(f"/institute/departments/{s['dept_a']}",
                          json={"name": "DeptA-v2", "code": "A"}, headers=_auth(hod)).status_code == 200
        assert client.put(f"/institute/departments/{s['dept_b']}",
                          json={"name": "nope", "code": "B"}, headers=_auth(hod)).status_code == 403

        listed = client.get("/institute/departments", headers=_auth(hod)).json()
        assert [d["id"] for d in listed] == [s["dept_a"]]

        assert client.post("/institute/courses",
                           json={"name": "bad-course", "department_id": s["dept_b"]},
                           headers=_auth(hod)).status_code == 403
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# full hierarchy + teacher assignment + enrollment uniqueness
# ---------------------------------------------------------------------------


def test_teacher_assignment_and_enrollment():
    s = _scaffold("tae")
    try:
        hod = _register(s["institution_id"], "tae-hod", "hod")
        teacher_tok = _register(s["institution_id"], "tae-teacher", "instructor")
        student_tok = _register(s["institution_id"], "tae-student", "student")
        teacher = _uid(teacher_tok)
        student = _uid(student_tok)

        year = client.post("/institute/academic-years",
                           json={"name": "2026-27", "is_current": True}, headers=_auth(hod)).json()
        course = client.post("/institute/courses",
                             json={"name": "MCA", "department_id": s["dept_a"]}, headers=_auth(hod)).json()
        sem = client.post("/institute/semesters",
                          json={"academic_year_id": year["id"], "course_id": course["id"],
                                "name": "Sem 1", "number": 1}, headers=_auth(hod)).json()
        div_a = client.post("/institute/divisions",
                            json={"semester_id": sem["id"], "name": "A"}, headers=_auth(hod)).json()
        subj = client.post("/institute/subjects",
                           json={"semester_id": sem["id"], "name": "Python", "code": "PY", "credits": 4},
                           headers=_auth(hod)).json()

        t = client.post("/institute/teacher-subjects",
                        json={"user_id": teacher, "subject_id": subj["id"], "division_id": div_a["id"]},
                        headers=_auth(hod))
        assert t.status_code == 201
        assert client.post("/institute/teacher-subjects",
                           json={"user_id": teacher, "subject_id": subj["id"], "division_id": div_a["id"]},
                           headers=_auth(hod)).status_code == 409

        mine = client.get("/institute/teacher-subjects", headers=_auth(teacher_tok)).json()
        assert len(mine) == 1 and mine[0]["subject_name"] == "Python"

        e = client.post("/institute/student-enrollments",
                        json={"user_id": student, "semester_id": sem["id"],
                              "division_id": div_a["id"], "roll_number": "MCA101"},
                        headers=_auth(hod))
        assert e.status_code == 201
        assert client.post("/institute/student-enrollments",
                           json={"user_id": student, "semester_id": sem["id"]},
                           headers=_auth(hod)).status_code == 409

        enrolled = client.get("/institute/student-enrollments", headers=_auth(student_tok)).json()
        assert len(enrolled) == 1 and enrolled[0]["roll_number"] == "MCA101"
        roster = client.get(f"/institute/student-enrollments?division_id={div_a['id']}",
                            headers=_auth(hod)).json()
        assert len(roster) == 1 and roster[0]["student_name"] == "tae-student"
    finally:
        _cleanup([s["institution_id"]])


def test_role_guards_on_mutating_routes():
    s = _scaffold("rg")
    try:
        teacher = _register(s["institution_id"], "rg-teacher", "instructor")
        student = _register(s["institution_id"], "rg-student", "student")
        assert client.post("/institute/departments", json={"name": "x"},
                           headers=_auth(teacher)).status_code == 403
        assert client.post("/institute/departments", json={"name": "x"},
                           headers=_auth(student)).status_code == 403
        assert client.get("/institute/departments", headers=_auth(student)).status_code == 200
        assert client.get("/institute/departments").status_code == 401
    finally:
        _cleanup([s["institution_id"]])


def test_teachers_and_students_dropdown_endpoints():
    s1, s2 = _scaffold("dd1"), _scaffold("dd2")
    try:
        _register(s1["institution_id"], "dd1-t", "instructor")
        _register(s1["institution_id"], "dd1-s", "student")
        _register(s2["institution_id"], "dd2-t", "instructor")
        viewer = _register(s1["institution_id"], "dd1-hod", "hod")

        teachers = client.get("/institute/teachers", headers=_auth(viewer)).json()
        names = [t["name"] for t in teachers]
        assert "dd1-t" in names and "dd2-t" not in names

        students = client.get("/institute/students", headers=_auth(viewer)).json()
        assert [s["name"] for s in students] == ["dd1-s"]
    finally:
        _cleanup([s1["institution_id"], s2["institution_id"]])