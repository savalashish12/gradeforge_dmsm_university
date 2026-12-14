"""Phase 14 gate: cross-role security audit (attendance, marks, HOD dept scope)."""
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
    Mark,
    MarkChangelog,
    MarkComponent,
    Notification,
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
    """Two departments (A: PHY, B: CHE), HOD-A scoped to A, admin, teachers,
    students, assignments of subjects, one PHY session started by tPHY."""
    db = SessionLocal()
    try:
        inst = Institution(name=f"audit-{tag}-{SUFFIX}")
        db.add(inst)
        db.commit()
        dA = Department(institution_id=inst.id, name="DeptA", code="A")
        dB = Department(institution_id=inst.id, name="DeptB", code="B")
        db.add_all([dA, dB])
        db.commit()
        cA = Course(institution_id=inst.id, department_id=dA.id, name="BSc-A", code="BSCA")
        cB = Course(institution_id=inst.id, department_id=dB.id, name="BSc-B", code="BSCB")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([cA, cB, year])
        db.commit()
        semA = Semester(academic_year_id=year.id, course_id=cA.id, name="Sem 1", number=1)
        semB = Semester(academic_year_id=year.id, course_id=cB.id, name="Sem 1", number=1)
        db.add_all([semA, semB])
        db.commit()
        divA = Division(semester_id=semA.id, name="A")
        divB = Division(semester_id=semB.id, name="B")
        phy = Subject(semester_id=semA.id, department_id=dA.id, name="Physics", code="PH")
        che = Subject(semester_id=semB.id, department_id=dB.id, name="Chemistry", code="CH")
        db.add_all([divA, divB, phy, che])
        db.commit()
        ids = {"institution_id": inst.id, "deptA": dA.id, "deptB": dB.id,
               "semA": semA.id, "semB": semB.id, "divA": divA.id, "divB": divB.id,
               "phy": phy.id, "che": che.id}
    finally:
        db.close()

    hodA = _register(ids["institution_id"], f"{tag}-hodA", "hod")
    adm = _register(ids["institution_id"], f"{tag}-adm", "hod")
    tP = _register(ids["institution_id"], f"{tag}-tphy", "instructor")
    tC = _register(ids["institution_id"], f"{tag}-tche", "instructor")
    sA = _register(ids["institution_id"], f"{tag}-sA", "student")
    sB = _register(ids["institution_id"], f"{tag}-sB", "student")
    ids.update({"hodA": hodA, "adm": adm, "tP": tP, "tC": tC, "sA": sA, "sB": sB,
                "sA_id": _uid(sA), "sB_id": _uid(sB),
                "tP_id": _uid(tP), "tC_id": _uid(tC)})
    db = SessionLocal()
    try:
        db.query(User).filter_by(email=f"{tag}-hodA-{SUFFIX}@x.test").update(
            {"department_id": ids["deptA"]})
        db.query(User).filter_by(email=f"{tag}-adm-{SUFFIX}@x.test").update(
            {"role": "admin", "department_id": None})
        db.commit()
    finally:
        db.close()
    # re-login so tokens exist (role read from DB per request; tokens stay valid)
    H = _auth(hodA)
    A = _auth(adm)
    assert client.post("/institute/teacher-subjects",
                       json={"user_id": ids["tP_id"], "subject_id": ids["phy"],
                             "division_id": ids["divA"]}, headers=H).status_code == 201
    # cross-department setup must go through the admin (HOD-A is dept-scoped)
    assert client.post("/institute/teacher-subjects",
                       json={"user_id": ids["tC_id"], "subject_id": ids["che"],
                             "division_id": ids["divB"]}, headers=A).status_code == 201
    for tok, uid, sem, div, hh in ((sA, ids["sA_id"], ids["semA"], ids["divA"], H),
                                   (sB, ids["sB_id"], ids["semB"], ids["divB"], A)):
        assert client.post("/institute/student-enrollments",
                           json={"user_id": uid, "semester_id": sem,
                                 "division_id": div}, headers=hh).status_code == 201
    # PHY component + marks for sA (by tP); CHE component (by admin)
    comp = client.post("/marks/components",
                       json={"subject_id": ids["phy"], "name": "MST-1",
                             "max_marks": 30, "weight_pct": 100},
                       headers=_auth(tP)).json()
    assert client.post("/marks/entry",
                       json={"component_id": comp["id"],
                             "rows": [{"user_id": ids["sA_id"], "marks_obtained": 24}]},
                       headers=_auth(tP)).status_code == 200
    che_comp = client.post("/marks/components",
                           json={"subject_id": ids["che"], "name": "MST-1",
                                 "max_marks": 30, "weight_pct": 30},
                           headers=_auth(adm)).json()
    ids.update({"comp_phy": comp["id"], "comp_che": che_comp["id"]})
    # PHY attendance session started by tP
    sess = client.post("/attendance/sessions",
                       json={"subject_id": ids["phy"], "division_id": ids["divA"]},
                       headers=_auth(tP)).json()
    key = client.post(f"/attendance/sessions/{sess['id']}/start",
                      json={"validity_minutes": 5}, headers=_auth(tP)).json()["key"]
    ids.update({"sess_phy": sess["id"], "key_phy": key})
    return ids


def _cleanup(inst_ids):
    db = SessionLocal()
    try:
        ids = [i for i in inst_ids if i]
        if not ids:
            return
        db.query(ResultPublication).filter(ResultPublication.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(Notification).filter(Notification.institution_id.in_(ids)).delete(
            synchronize_session=False)
        sess_ids = [x.id for x in db.query(AttendanceSession).filter(
            AttendanceSession.institution_id.in_(ids)).all()]
        if sess_ids:
            db.query(AttendanceRecord).filter(
                AttendanceRecord.session_id.in_(sess_ids)).delete(synchronize_session=False)
            db.query(AttendanceSession).filter(
                AttendanceSession.id.in_(sess_ids)).delete(synchronize_session=False)
        comp_ids = [c.id for c in db.query(MarkComponent).filter(
            MarkComponent.institution_id.in_(ids)).all()]
        if comp_ids:
            mids = [m.id for m in db.query(Mark).filter(
                Mark.component_id.in_(comp_ids)).all()]
            if mids:
                db.query(MarkChangelog).filter(
                    MarkChangelog.mark_id.in_(mids)).delete(synchronize_session=False)
            db.query(Mark).filter(Mark.component_id.in_(comp_ids)).delete(
                synchronize_session=False)
            db.query(MarkComponent).filter(MarkComponent.id.in_(comp_ids)).delete(
                synchronize_session=False)
        sem_ids = [x.id for x in db.query(Semester).join(Course).filter(
            Course.institution_id.in_(ids)).all()]
        if sem_ids:
            db.query(StudentEnrollment).filter(
                StudentEnrollment.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            div_ids = [d.id for d in db.query(Division).filter(
                Division.semester_id.in_(sem_ids)).all()]
            if div_ids:
                db.query(TeacherSubject).filter(
                    TeacherSubject.division_id.in_(div_ids)).delete(synchronize_session=False)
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
# 1. student cannot touch teacher attendance
# ---------------------------------------------------------------------------


def test_student_cannot_manage_attendance():
    s = _scaffold("a1")
    try:
        assert client.post("/attendance/sessions",
                           json={"subject_id": s["phy"], "division_id": s["divA"]},
                           headers=_auth(s["sA"])).status_code == 403
        assert client.post(f"/attendance/sessions/{s['sess_phy']}/start",
                           headers=_auth(s["sA"])).status_code == 403
        assert client.post(f"/attendance/sessions/{s['sess_phy']}/close",
                           headers=_auth(s["sA"])).status_code == 403
        # ...but the enrolled student CAN mark with the key
        assert client.post("/attendance/mark",
                           json={"session_id": s["sess_phy"], "key": s["key_phy"]},
                           headers=_auth(s["sA"])).status_code == 201
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# 2. student cannot see other students' marks
# ---------------------------------------------------------------------------


def test_student_cannot_see_other_marks():
    s = _scaffold("a2")
    try:
        assert client.get(f"/marks/subject/{s['phy']}/summary",
                          headers=_auth(s["sA"])).status_code == 403
        assert client.get(f"/marks/analytics/subject/{s['phy']}",
                          headers=_auth(s["sA"])).status_code == 403
        # P1: marks are visible to students only after publishing.
        pub = client.post("/marks/publish",
                          json={"subject_id": s["phy"], "division_id": s["divA"]},
                          headers=_auth(s["tP"]))
        assert pub.status_code == 201, pub.text
        mine = client.get("/marks/mine", headers=_auth(s["sA"])).json()
        phy = next(v for v in mine["subjects"] if v["subject_id"] == s["phy"])
        assert phy["pct"] == 80.0  # own marks only (24/30)
        mine_b = client.get("/marks/mine", headers=_auth(s["sB"])).json()
        assert all(v["subject_id"] != s["phy"] for v in mine_b["subjects"])
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# 3. teacher cannot touch another subject
# ---------------------------------------------------------------------------


def test_teacher_cannot_touch_other_subject():
    s = _scaffold("a3")
    try:
        T = _auth(s["tP"])
        assert client.post("/marks/components",
                           json={"subject_id": s["che"], "name": "X",
                                 "max_marks": 10, "weight_pct": 10}, headers=T).status_code == 403
        assert client.post("/marks/entry",
                           json={"component_id": s["comp_che"],
                                 "rows": [{"user_id": s["sB_id"], "marks_obtained": 5}]},
                           headers=T).status_code == 403
        assert client.get(f"/marks/subject/{s['che']}/summary", headers=T).status_code == 403
        assert client.post("/attendance/sessions",
                           json={"subject_id": s["che"], "division_id": s["divB"]},
                           headers=T).status_code == 403
        assert client.get(f"/analytics/performance/student/{s['sB_id']}",
                          headers=T).status_code == 403
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# 4. HOD cannot touch another department (but can manage own)
# ---------------------------------------------------------------------------


def test_hod_cannot_touch_other_department():
    s = _scaffold("a4")
    try:
        H = _auth(s["hodA"])
        # blocked on dept B
        assert client.post("/marks/components",
                           json={"subject_id": s["che"], "name": "Y",
                                 "max_marks": 10, "weight_pct": 10}, headers=H).status_code == 403
        assert client.post("/marks/entry",
                           json={"component_id": s["comp_che"],
                                 "rows": [{"user_id": s["sB_id"], "marks_obtained": 5}]},
                           headers=H).status_code == 403
        assert client.get(f"/marks/subject/{s['che']}/summary", headers=H).status_code == 403
        assert client.post("/attendance/sessions",
                           json={"subject_id": s["che"], "division_id": s["divB"]},
                           headers=H).status_code == 403
        assert client.get(f"/attendance/sessions/{s['sess_phy']}/status",
                          headers=H).status_code == 200  # own dept visible
        assert client.get(f"/analytics/performance/student/{s['sB_id']}",
                          headers=H).status_code == 403
        assert client.get(f"/analytics/performance/class/{s['divB']}",
                          headers=H).status_code == 403
        # allowed on own dept A
        assert client.post("/marks/components",
                           json={"subject_id": s["phy"], "name": "HOD-OK",
                                 "max_marks": 10, "weight_pct": 10}, headers=H).status_code == 201
        assert client.get(f"/marks/subject/{s['phy']}/summary", headers=H).status_code == 200
        assert client.get(f"/analytics/performance/student/{s['sA_id']}",
                          headers=H).status_code == 200
        inst = client.get("/analytics/performance/institute", headers=H).json()
        assert inst["count"] == 1  # only dept-A student visible
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# 5. admin sees everything
# ---------------------------------------------------------------------------


def test_admin_sees_all_departments():
    s = _scaffold("a5")
    try:
        A = _auth(s["adm"])
        assert client.get(f"/marks/subject/{s['phy']}/summary", headers=A).status_code == 200
        assert client.get(f"/marks/subject/{s['che']}/summary", headers=A).status_code == 200
        assert client.post("/marks/components",
                           json={"subject_id": s["che"], "name": "ADM-OK",
                                 "max_marks": 10, "weight_pct": 10}, headers=A).status_code == 201
        st = client.get(f"/attendance/sessions/{s['sess_phy']}/status", headers=A).json()
        assert "records" in st
        inst = client.get("/analytics/performance/institute", headers=A).json()
        assert inst["count"] == 2
        assert {d["department_name"] for d in inst["departments"]} == {"DeptA", "DeptB"}
    finally:
        _cleanup([s["institution_id"]])
