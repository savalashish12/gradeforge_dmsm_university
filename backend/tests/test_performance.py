"""Phase 13 gate: performance analytics (composite, classification, flags, guards)."""
import uuid
from datetime import date

from fastapi.testclient import TestClient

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
    Mark,
    MarkChangelog,
    MarkComponent,
    Notification,
    Rubric,
    Semester,
    StudentEnrollment,
    Subject,
    Submission,
    TeacherSubject,
    User,
)
from app.services.performance_analytics import (
    classify,
    composite_score,
    flags_for,
    pct,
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
    """Class with teacher (PHY/A), teacher2 (nothing), strong s1 + weak s2.

    s1: att 4/4, marks 80, assign 2/2, eval mean 85 -> 88.5 Excellent.
    s2: att 1/4, marks 30, assign 1/2, eval 40      -> 34.0 Needs Attention.
    """
    db = SessionLocal()
    try:
        inst = Institution(name=f"perf-{tag}-{SUFFIX}")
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
        div = Division(semester_id=sem.id, name="A")
        subj = Subject(semester_id=sem.id, department_id=dept.id, name="Physics", code="PH")
        rubric = Rubric(institution_id=inst.id, name="R", assignment_type="essay", version=1)
        db.add_all([div, subj, rubric])
        db.commit()
        ids = {"institution_id": inst.id, "semester_id": sem.id, "div_id": div.id,
               "subj_id": subj.id, "rubric_id": rubric.id}
    finally:
        db.close()

    hod = _register(ids["institution_id"], f"{tag}-hod", "hod")
    t = _register(ids["institution_id"], f"{tag}-t", "instructor")
    t2 = _register(ids["institution_id"], f"{tag}-t2", "instructor")
    s1 = _register(ids["institution_id"], f"{tag}-s1", "student")
    s2 = _register(ids["institution_id"], f"{tag}-s2", "student")
    ids.update({"hod": hod, "t": t, "t2": t2, "s1": s1, "s2": s2,
                "s1_id": _uid(s1), "s2_id": _uid(s2), "t_id": _uid(t)})
    H = _auth(hod)
    assert client.post("/institute/teacher-subjects",
                       json={"user_id": ids["t_id"], "subject_id": ids["subj_id"],
                             "division_id": ids["div_id"]}, headers=H).status_code == 201
    for tok in (s1, s2):
        assert client.post("/institute/student-enrollments",
                           json={"user_id": _uid(tok), "semester_id": ids["semester_id"],
                                 "division_id": ids["div_id"]}, headers=H).status_code == 201

    # marks via API: MST-1 (30/30wt) + ESE (70/70wt)
    mst = client.post("/marks/components",
                      json={"subject_id": ids["subj_id"], "name": "MST-1",
                            "max_marks": 30, "weight_pct": 30},
                      headers=_auth(t)).json()
    ese = client.post("/marks/components",
                      json={"subject_id": ids["subj_id"], "name": "ESE",
                            "max_marks": 70, "weight_pct": 70},
                      headers=_auth(t)).json()
    assert client.post("/marks/entry",
                       json={"component_id": mst["id"],
                             "rows": [{"user_id": ids["s1_id"], "marks_obtained": 24},
                                      {"user_id": ids["s2_id"], "marks_obtained": 9}]},
                       headers=_auth(t)).status_code == 200
    assert client.post("/marks/entry",
                       json={"component_id": ese["id"],
                             "rows": [{"user_id": ids["s1_id"], "marks_obtained": 56},
                                      {"user_id": ids["s2_id"], "marks_obtained": 21}]},
                       headers=_auth(t)).status_code == 200

    # assignments via API (fires inbox trigger) + submissions + evals via DB
    a1 = client.post("/assignments", json={"name": "HW1"}, headers=_auth(t)).json()
    a2 = client.post("/assignments", json={"name": "HW2"}, headers=_auth(t)).json()
    db = SessionLocal()
    try:
        subs = []
        for aid, uid in ((a1["id"], ids["s1_id"]), (a2["id"], ids["s1_id"]),
                         (a1["id"], ids["s2_id"])):
            sb = Submission(assignment_id=aid, user_id=uid,
                            file_path=f"perf-{tag}.pdf", status="DONE")
            db.add(sb)
            subs.append(sb)
        db.flush()
        db.add_all([
            Evaluation(submission_id=subs[0].id, rubric_id=ids["rubric_id"],
                       rubric_version=1, status="DONE", final_score=80.0),
            Evaluation(submission_id=subs[1].id, rubric_id=ids["rubric_id"],
                       rubric_version=1, status="DONE", final_score=90.0),
            Evaluation(submission_id=subs[2].id, rubric_id=ids["rubric_id"],
                       rubric_version=1, status="DONE", final_score=40.0),
        ])
        # attendance: 4 sessions, s1 present all, s2 present one
        sessions = []
        for i, stype in enumerate(("ENTRY", "EXIT", "ENTRY", "EXIT")):
            se = AttendanceSession(
                institution_id=ids["institution_id"], subject_id=ids["subj_id"],
                division_id=ids["div_id"], created_by=ids["t_id"],
                session_type=stype, session_date=date.today(),
                validity_minutes=5, is_active=False)
            # unique per (subject, division, date, type): ENTRY/EXIT alternate,
            # need distinct dates for the repeats
            if i >= 2:
                from datetime import timedelta
                se.session_date = date.today() - timedelta(days=7)
            db.add(se)
            sessions.append(se)
        db.flush()
        for i, se in enumerate(sessions):
            db.add(AttendanceRecord(institution_id=ids["institution_id"],
                                    session_id=se.id, user_id=ids["s1_id"],
                                    status="PRESENT"))
            if i == 0:
                db.add(AttendanceRecord(institution_id=ids["institution_id"],
                                        session_id=se.id, user_id=ids["s2_id"],
                                        status="PRESENT"))
        db.commit()
    finally:
        db.close()
    return ids


def _cleanup(inst_ids):
    db = SessionLocal()
    try:
        ids = [i for i in inst_ids if i]
        if not ids:
            return
        db.query(Notification).filter(Notification.institution_id.in_(ids)).delete(
            synchronize_session=False)
        sub_ids = [x.id for x in db.query(Submission).join(Assignment).filter(
            Assignment.institution_id.in_(ids)).all()]
        if sub_ids:
            db.query(Evaluation).filter(Evaluation.submission_id.in_(sub_ids)).delete(
                synchronize_session=False)
            db.query(Submission).filter(Submission.id.in_(sub_ids)).delete(
                synchronize_session=False)
        db.query(Assignment).filter(Assignment.institution_id.in_(ids)).delete(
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
            subjs = [x.id for x in db.query(Subject).filter(
                Subject.semester_id.in_(sem_ids)).all()]
            if subjs:
                db.query(Subject).filter(Subject.id.in_(subjs)).delete(
                    synchronize_session=False)
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(
                synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(
                synchronize_session=False)
        db.query(AcademicYear).filter(AcademicYear.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(Course).filter(Course.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(Rubric).filter(Rubric.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(User).filter(User.institution_id.in_(ids)).delete(synchronize_session=False)
        db.query(Department).filter(Department.institution_id.in_(ids)).delete(
            synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_(ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


# ---------------------------------------------------------------------------
# pure engine
# ---------------------------------------------------------------------------


def test_engine_composite_classify_flags():
    assert composite_score(100, 80, 100, 85) == 88.5
    assert composite_score(25, 30, 50, 40) == 34.0
    assert classify(80) == "Excellent" and classify(79.99) == "Good"
    assert classify(60) == "Good" and classify(59.99) == "Needs Attention"
    assert flags_for(100, 80, 88.5) == []
    assert flags_for(25, 30, 34.0) == ["LOW_ATTENDANCE", "LOW_MARKS", "AT_RISK"]
    assert pct(1, 4) == 25.0 and pct(0, 0) == 100.0


# ---------------------------------------------------------------------------
# API: own view + math
# ---------------------------------------------------------------------------


def test_student_own_performance_math():
    s = _scaffold("own")
    try:
        r1 = client.get("/analytics/performance/student", headers=_auth(s["s1"])).json()
        assert r1["composite"] == 88.5, r1
        assert r1["classification"] == "Excellent" and r1["flags"] == []
        assert r1["attendance_pct"] == 100.0 and r1["marks_pct"] == 80.0
        assert r1["assignments_pct"] == 100.0 and r1["eval_pct"] == 85.0

        r2 = client.get("/analytics/performance/student", headers=_auth(s["s2"])).json()
        assert r2["composite"] == 34.0, r2
        assert r2["classification"] == "Needs Attention"
        assert r2["flags"] == ["LOW_ATTENDANCE", "LOW_MARKS", "AT_RISK"]
    finally:
        _cleanup([s["institution_id"]])


def test_guards_own_data_only():
    s = _scaffold("guards")
    try:
        # student cannot pull another student
        assert client.get(f"/analytics/performance/student/{s['s2_id']}",
                          headers=_auth(s["s1"])).status_code == 403
        # teacher who teaches them can
        assert client.get(f"/analytics/performance/student/{s['s1_id']}",
                          headers=_auth(s["t"])).status_code == 200
        # unassigned teacher cannot
        assert client.get(f"/analytics/performance/student/{s['s1_id']}",
                          headers=_auth(s["t2"])).status_code == 403
        # class view: teacher ok, student forbidden, outsider forbidden
        assert client.get(f"/analytics/performance/class/{s['div_id']}",
                          headers=_auth(s["t"])).status_code == 200
        assert client.get(f"/analytics/performance/class/{s['div_id']}",
                          headers=_auth(s["s1"])).status_code == 403
        assert client.get(f"/analytics/performance/class/{s['div_id']}",
                          headers=_auth(s["t2"])).status_code == 403
        # institute: staff only
        assert client.get("/analytics/performance/institute",
                          headers=_auth(s["hod"])).status_code == 200
        assert client.get("/analytics/performance/institute",
                          headers=_auth(s["t"])).status_code == 403
        assert client.get("/analytics/performance/institute",
                          headers=_auth(s["s1"])).status_code == 403
    finally:
        _cleanup([s["institution_id"]])


def test_class_institute_flagged_and_isolation():
    s1, s2 = _scaffold("isoA"), _scaffold("isoB")
    try:
        cls = client.get(f"/analytics/performance/class/{s1['div_id']}",
                         headers=_auth(s1["t"])).json()
        assert cls["count"] == 2
        assert cls["mean_composite"] == 61.25
        assert [f["user_id"] for f in cls["flagged"]] == [s1["s2_id"]]

        inst = client.get("/analytics/performance/institute",
                          headers=_auth(s1["hod"])).json()
        assert inst["count"] == 2 and inst["flagged_count"] == 1
        assert inst["departments"][0]["mean_composite"] == 61.25

        flagged = client.get("/analytics/performance/flagged",
                             headers=_auth(s1["t"])).json()
        assert [f["user_id"] for f in flagged] == [s1["s2_id"]]

        # isolation: B sees none of A's data
        assert client.get(f"/analytics/performance/student/{s1['s1_id']}",
                          headers=_auth(s2["t"])).status_code in (403, 404)
        assert client.get(f"/analytics/performance/class/{s1['div_id']}",
                          headers=_auth(s2["t"])).status_code == 403
        b_flag = client.get("/analytics/performance/flagged",
                            headers=_auth(s2["hod"])).json()
        assert [f["user_id"] for f in b_flag] == [s2["s2_id"]]
    finally:
        _cleanup([s1["institution_id"], s2["institution_id"]])
