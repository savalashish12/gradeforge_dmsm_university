"""Phase 11 gate: marks & gradebook (components, entry, changelog, engine, guards)."""
import uuid

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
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
from app.services.marks_engine import (
    calculate_grade,
    overall_pct,
    subject_class_stats,
    subject_pct,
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
        # P0: staff registrations are pending; approve directly (simulates admin approval).
        db = SessionLocal()
        try:
            u = db.query(User).filter_by(email=email).first()
            if u:
                u.approval_status = "approved"
                db.commit()
        finally:
            db.close()
    return client.post("/auth/login", json={"email": email, "password": "secret123"}).json()[
        "access_token"
    ]


def _auth(token: str):
    return {"Authorization": f"Bearer {token}"}


def _uid(token: str) -> str:
    return client.get("/auth/me", headers=_auth(token)).json()["id"]


def _scaffold(tag: str) -> dict:
    """Institution + class (dept/course/year/sem/divA/subjectPHY + subjectCHE),
    teacher assigned to PHY, teacher2 assigned to CHE, two students enrolled."""
    db = SessionLocal()
    try:
        inst = Institution(name=f"marks-{tag}-{SUFFIX}")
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
        phy = Subject(semester_id=sem.id, department_id=dept.id, name="Physics", code="PH")
        che = Subject(semester_id=sem.id, department_id=dept.id, name="Chemistry", code="CH")
        db.add_all([div, phy, che])
        db.commit()
        ids = {
            "institution_id": inst.id,
            "semester_id": sem.id,
            "div_id": div.id,
            "phy_id": phy.id,
            "che_id": che.id,
        }
    finally:
        db.close()

    hod = _register(ids["institution_id"], f"{tag}-hod", "hod")
    t1 = _register(ids["institution_id"], f"{tag}-tphy", "instructor")
    t2 = _register(ids["institution_id"], f"{tag}-tche", "instructor")
    s1 = _register(ids["institution_id"], f"{tag}-s1", "student")
    s2 = _register(ids["institution_id"], f"{tag}-s2", "student")
    ids.update({
        "hod": hod, "tphy": t1, "tche": t2, "s1": s1, "s2": s2,
        "s1_id": _uid(s1), "s2_id": _uid(s2),
    })
    for tok, subj in ((t1, ids["phy_id"]), (t2, ids["che_id"])):
        r = client.post("/institute/teacher-subjects",
                        json={"user_id": _uid(tok), "subject_id": subj,
                              "division_id": ids["div_id"]}, headers=_auth(hod))
        assert r.status_code == 201, r.text
    for tok in (s1, s2):
        r = client.post("/institute/student-enrollments",
                        json={"user_id": _uid(tok), "semester_id": ids["semester_id"],
                              "division_id": ids["div_id"]}, headers=_auth(hod))
        assert r.status_code == 201, r.text
    return ids


def _component(s: dict, token: str, subject: str, name: str = "MST-1",
               max_marks: float = 30, weight: float = 30,
               ctype: str = "MST") -> dict:
    r = client.post("/marks/components",
                    json={"subject_id": s[subject], "name": name,
                          "max_marks": max_marks, "weight_pct": weight,
                          "component_type": ctype}, headers=_auth(token))
    assert r.status_code == 201, r.text
    return r.json()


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
        mark_ids = [m.id for m in db.query(Mark).filter(Mark.institution_id.in_(ids)).all()]
        if mark_ids:
            db.query(MarkChangelog).filter(MarkChangelog.mark_id.in_(mark_ids)).delete(
                synchronize_session=False)
        db.query(Mark).filter(Mark.institution_id.in_(ids)).delete(synchronize_session=False)
        comp_ids = [c.id for c in db.query(MarkComponent).filter(
            MarkComponent.institution_id.in_(ids)).all()]
        if comp_ids:
            db.query(Mark).filter(Mark.component_id.in_(comp_ids)).delete(
                synchronize_session=False)
        db.query(MarkComponent).filter(MarkComponent.institution_id.in_(ids)).delete(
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
# engine unit checks
# ---------------------------------------------------------------------------


def test_engine_math_and_grades():
    rows = [
        {"obtained": 24, "max_marks": 30, "weight_pct": 30},
        {"obtained": 56, "max_marks": 70, "weight_pct": 70},
    ]
    assert subject_pct(rows) == 80.0
    assert calculate_grade(84.99) == "A+"
    assert calculate_grade(85.0) == "O"
    assert calculate_grade(34.9) == "F"
    assert calculate_grade(35.0) == "C"
    assert overall_pct([80.0, 90.0]) == 85.0
    assert overall_pct([]) == 0.0
    assert subject_pct([]) == 0.0
    stats = subject_class_stats([90.0, 80.0, 40.0])
    assert stats["count"] == 3 and stats["mean"] == 70.0
    assert stats["grade_distribution"] == {"O": 1, "A+": 1, "C": 1}
    assert subject_class_stats([])["count"] == 0


# ---------------------------------------------------------------------------
# component CRUD + guards
# ---------------------------------------------------------------------------


def test_component_crud_and_guards():
    s = _scaffold("comp")
    try:
        c = _component(s, s["tphy"], "phy_id")
        assert c["max_marks"] == 30 and c["component_type"] == "MST"

        # duplicate name -> 409
        assert client.post("/marks/components",
                           json={"subject_id": s["phy_id"], "name": "MST-1",
                                 "max_marks": 30, "weight_pct": 30},
                           headers=_auth(s["tphy"])).status_code == 409
        # bad values -> 400
        assert client.post("/marks/components",
                           json={"subject_id": s["phy_id"], "name": "X",
                                 "max_marks": 0, "weight_pct": 10},
                           headers=_auth(s["tphy"])).status_code == 400
        assert client.post("/marks/components",
                           json={"subject_id": s["phy_id"], "name": "X",
                                 "max_marks": 10, "weight_pct": 150},
                           headers=_auth(s["tphy"])).status_code == 400

        # unassigned teacher (CHE) cannot touch PHY
        assert client.post("/marks/components",
                           json={"subject_id": s["phy_id"], "name": "Y",
                                 "max_marks": 10, "weight_pct": 10},
                           headers=_auth(s["tche"])).status_code == 403
        # student cannot create
        assert client.post("/marks/components",
                           json={"subject_id": s["phy_id"], "name": "Y",
                                 "max_marks": 10, "weight_pct": 10},
                           headers=_auth(s["s1"])).status_code == 403
        # student can list components of enrolled semester
        listed = client.get(f"/marks/components?subject_id={s['phy_id']}",
                            headers=_auth(s["s1"])).json()
        assert [x["name"] for x in listed] == ["MST-1"]

        # update + delete
        u = client.put(f"/marks/components/{c['id']}",
                       json={"subject_id": s["phy_id"], "name": "MST-1",
                             "max_marks": 30, "weight_pct": 40,
                             "component_type": "MST"},
                       headers=_auth(s["tphy"]))
        assert u.status_code == 200 and u.json()["weight_pct"] == 40
        assert client.delete(f"/marks/components/{c['id']}",
                             headers=_auth(s["tphy"])).status_code == 204
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# entry: validation, upsert, changelog
# ---------------------------------------------------------------------------


def test_entry_validation_upsert_changelog():
    s = _scaffold("entry")
    try:
        c = _component(s, s["tphy"], "phy_id")

        # over-max rejects whole batch
        r = client.post("/marks/entry",
                        json={"component_id": c["id"],
                              "rows": [{"user_id": s["s1_id"], "marks_obtained": 25},
                                       {"user_id": s["s2_id"], "marks_obtained": 99}]},
                        headers=_auth(s["tphy"]))
        assert r.status_code == 400, r.text
        # nothing written on validation failure
        db = SessionLocal()
        try:
            assert db.query(Mark).filter_by(component_id=c["id"]).count() == 0
        finally:
            db.close()

        # valid bulk create
        r = client.post("/marks/entry",
                        json={"component_id": c["id"],
                              "rows": [{"user_id": s["s1_id"], "marks_obtained": 24},
                                       {"user_id": s["s2_id"], "marks_obtained": 18}]},
                        headers=_auth(s["tphy"]))
        assert r.status_code == 200, r.text
        assert r.json() == {"component_id": c["id"], "created": 2, "updated": 0, "unchanged": 0}

        # re-entry with changes -> UPDATE + changelog rows
        r = client.post("/marks/entry",
                        json={"component_id": c["id"],
                              "rows": [{"user_id": s["s1_id"], "marks_obtained": 27},
                                       {"user_id": s["s2_id"], "marks_obtained": 18}]},
                        headers=_auth(s["tphy"]))
        assert r.json() == {"component_id": c["id"], "created": 0, "updated": 1, "unchanged": 1}

        db = SessionLocal()
        try:
            marks = db.query(Mark).filter_by(component_id=c["id"]).all()
            assert len(marks) == 2  # UNIQUE — never duplicates
            logs = (
                db.query(MarkChangelog)
                .filter(MarkChangelog.mark_id.in_([m.id for m in marks]))
                .order_by(MarkChangelog.created_at)
                .all()
            )
            actions = [lg.action for lg in logs]
            assert actions == ["CREATE", "CREATE", "UPDATE"], actions
            upd = [lg for lg in logs if lg.action == "UPDATE"][0]
            assert upd.old_value == 24 and upd.new_value == 27
            assert all(lg.changed_by for lg in logs)
        finally:
            db.close()

        # component with marks cannot be deleted; max cannot drop below recorded
        assert client.delete(f"/marks/components/{c['id']}",
                             headers=_auth(s["tphy"])).status_code == 409
        assert client.put(f"/marks/components/{c['id']}",
                          json={"subject_id": s["phy_id"], "name": "MST-1",
                                "max_marks": 10, "weight_pct": 30, "component_type": "MST"},
                          headers=_auth(s["tphy"])).status_code == 400
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# student views: own-marks-only + semester % + grades
# ---------------------------------------------------------------------------


def test_student_views_and_math():
    s = _scaffold("views")
    try:
        mst = _component(s, s["tphy"], "phy_id", name="MST-1", max_marks=30, weight=30)
        ese = _component(s, s["tphy"], "phy_id", name="ESE", max_marks=70, weight=70,
                         ctype="ESE")
        client.post("/marks/entry",
                    json={"component_id": mst["id"],
                          "rows": [{"user_id": s["s1_id"], "marks_obtained": 24},
                                   {"user_id": s["s2_id"], "marks_obtained": 15}]},
                    headers=_auth(s["tphy"]))
        client.post("/marks/entry",
                    json={"component_id": ese["id"],
                          "rows": [{"user_id": s["s1_id"], "marks_obtained": 56},
                                   {"user_id": s["s2_id"], "marks_obtained": 35}]},
                    headers=_auth(s["tphy"]))

        # P1: students only see published subjects (weights 30+70=100).
        pub = client.post("/marks/publish",
                          json={"subject_id": s["phy_id"], "division_id": s["div_id"]},
                          headers=_auth(s["tphy"]))
        assert pub.status_code == 201, pub.text

        mine = client.get("/marks/mine", headers=_auth(s["s1"])).json()
        phy = next(v for v in mine["subjects"] if v["subject_id"] == s["phy_id"])
        assert phy["pct"] == 80.0 and phy["grade"] == "A+"
        assert {c["component_name"]: c["obtained"] for c in phy["components"]} == {
            "MST-1": 24, "ESE": 56}
        # s2: (15/30*30 + 35/70*70)/100 = 50 -> B
        mine2 = client.get("/marks/mine", headers=_auth(s["s2"])).json()
        phy2 = next(v for v in mine2["subjects"] if v["subject_id"] == s["phy_id"])
        assert phy2["pct"] == 50.0 and phy2["grade"] == "B"

        # semester view
        sem = client.get(f"/marks/mine/semester/{s['semester_id']}",
                         headers=_auth(s["s1"])).json()
        assert sem["overall_pct"] == mine["overall_pct"]
        assert sem["overall_grade"] == mine["overall_grade"]

        # staff-only endpoints reject students
        assert client.get(f"/marks/subject/{s['phy_id']}/summary",
                          headers=_auth(s["s1"])).status_code == 403
        assert client.get(f"/marks/analytics/subject/{s['phy_id']}",
                          headers=_auth(s["s1"])).status_code == 403
        assert client.get("/marks/mine", headers=_auth(s["tphy"])).status_code == 403
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# teacher scope: assigned-subject-only + summary/analytics + isolation
# ---------------------------------------------------------------------------


def test_teacher_scope_summary_analytics_isolation():
    s1, s2 = _scaffold("scopeA"), _scaffold("scopeB")
    try:
        c = _component(s1, s1["tphy"], "phy_id")
        client.post("/marks/entry",
                    json={"component_id": c["id"],
                          "rows": [{"user_id": s1["s1_id"], "marks_obtained": 27}]},
                    headers=_auth(s1["tphy"]))

        # CHE teacher cannot read/enter PHY
        assert client.get(f"/marks/subject/{s1['phy_id']}/summary",
                          headers=_auth(s1["tche"])).status_code == 403
        assert client.post("/marks/entry",
                           json={"component_id": c["id"],
                                 "rows": [{"user_id": s1["s1_id"], "marks_obtained": 20}]},
                           headers=_auth(s1["tche"])).status_code == 403

        # PHY teacher: summary shows roster pct + stats
        summ = client.get(f"/marks/subject/{s1['phy_id']}/summary",
                          headers=_auth(s1["tphy"])).json()
        by_id = {st["user_id"]: st for st in summ["students"]}
        assert by_id[s1["s1_id"]]["pct"] == 90.0
        assert by_id[s1["s1_id"]]["grade"] == "O"
        assert summ["stats"]["count"] == 2  # both enrolled students in roster

        ana = client.get(f"/marks/analytics/subject/{s1['phy_id']}",
                         headers=_auth(s1["tphy"])).json()
        assert ana["stats"]["max"] == 90.0
        assert {"grade": "O", "count": 1} in ana["grade_distribution"]
        assert ana["component_averages"][0]["average"] == 27.0

        # cross-institution: B's teacher cannot see A's subject or components
        assert client.get(f"/marks/subject/{s1['phy_id']}/summary",
                          headers=_auth(s2["tphy"])).status_code in (403, 404)
        assert client.get(f"/marks/components?subject_id={s1['phy_id']}",
                          headers=_auth(s2["s1"])).status_code == 403
        # B's student sees nothing of A
        assert all(v["subject_id"] != s1["phy_id"]
                   for v in client.get("/marks/mine", headers=_auth(s2["s1"])).json()["subjects"])
    finally:
        _cleanup([s1["institution_id"], s2["institution_id"]])
