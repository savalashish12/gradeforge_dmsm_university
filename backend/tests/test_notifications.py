"""Phase 12 gate: notification inbox (CRUD, read/unread, triggers, isolation)."""
import uuid

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    Assignment,
    Course,
    Department,
    Division,
    Evaluation,
    HumanReview,
    Institution,
    Mark,
    MarkChangelog,
    MarkComponent,
    Notification,
    Rubric,
    RubricCriterion,
    Semester,
    StudentEnrollment,
    Subject,
    Submission,
    TeacherSubject,
    User,
)
from app.services.notification_service import notify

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


def _institution(tag: str) -> str:
    db = SessionLocal()
    try:
        inst = Institution(name=f"notif-{tag}-{SUFFIX}")
        db.add(inst)
        db.commit()
        return inst.id
    finally:
        db.close()


def _inbox(token: str, unread_only: bool = False) -> dict:
    q = "/notifications" + ("?unread_only=true" if unread_only else "")
    r = client.get(q, headers=_auth(token))
    assert r.status_code == 200, r.text
    return r.json()


def _cleanup(inst_ids):
    db = SessionLocal()
    try:
        ids = [i for i in inst_ids if i]
        if not ids:
            return
        db.query(Notification).filter(Notification.institution_id.in_(ids)).delete(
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
            sub_ids = [x.id for x in db.query(Subject).filter(
                Subject.semester_id.in_(sem_ids)).all()]
            if sub_ids:
                comp_ids = [c.id for c in db.query(MarkComponent).filter(
                    MarkComponent.subject_id.in_(sub_ids)).all()]
                mids = [m.id for m in db.query(Mark).filter(
                    Mark.component_id.in_(comp_ids)).all()] if comp_ids else []
                if mids:
                    db.query(MarkChangelog).filter(
                        MarkChangelog.mark_id.in_(mids)).delete(synchronize_session=False)
                if comp_ids:
                    db.query(Mark).filter(
                        Mark.component_id.in_(comp_ids)).delete(synchronize_session=False)
                    db.query(MarkComponent).filter(
                        MarkComponent.id.in_(comp_ids)).delete(synchronize_session=False)
            db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).delete(
                synchronize_session=False)
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(
                synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(
                synchronize_session=False)
        # eval-flow leftovers (rubrics only used by the publish test)
        rub_ids = [x.id for x in db.query(Rubric).filter(
            Rubric.institution_id.in_(ids)).all()]
        if rub_ids:
            db.query(RubricCriterion).filter(
                RubricCriterion.rubric_id.in_(rub_ids)).delete(synchronize_session=False)
            db.query(Rubric).filter(Rubric.id.in_(rub_ids)).delete(
                synchronize_session=False)
        db.query(Assignment).filter(Assignment.institution_id.in_(ids)).delete(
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
# inbox CRUD + read/unread + isolation
# ---------------------------------------------------------------------------


def test_inbox_crud_and_isolation():
    ia, ib = _institution("a"), _institution("b")
    try:
        _register(ia, "na-teacher", "instructor")  # population only
        sa = _register(ia, "na-stud", "student")
        sb = _register(ib, "nb-stud", "student")
        sa_id, sb_id = _uid(sa), _uid(sb)

        db = SessionLocal()
        try:
            notify(db, sa_id, "Hello", "first", "INFO")
            notify(db, sa_id, "Second", "second", "MARKS")
            notify(db, sb_id, "Other inst", "x", "INFO")
            db.commit()
        finally:
            db.close()

        box = _inbox(sa)
        assert box["unread_count"] == 2
        assert [n["title"] for n in box["notifications"]] == ["Second", "Hello"]  # newest first
        assert _inbox(sa, unread_only=True)["unread_count"] == 2

        first_id = box["notifications"][1]["id"]
        r = client.patch(f"/notifications/{first_id}/read", headers=_auth(sa))
        assert r.status_code == 200 and r.json()["is_read"] is True
        assert _inbox(sa)["unread_count"] == 1

        # isolation: A cannot see/touch B's rows
        b_box = _inbox(sb)
        assert len(b_box["notifications"]) == 1
        b_id = b_box["notifications"][0]["id"]
        assert client.patch(f"/notifications/{b_id}/read", headers=_auth(sa)).status_code == 404
        assert client.delete(f"/notifications/{b_id}", headers=_auth(sa)).status_code == 404
        assert client.patch(f"/notifications/{b_id}/read").status_code == 401

        # read-all + delete
        assert client.patch("/notifications/read-all", headers=_auth(sa)).json() == {"marked": 1}
        assert _inbox(sa)["unread_count"] == 0
        assert client.delete(f"/notifications/{first_id}", headers=_auth(sa)).status_code == 204
        assert len(_inbox(sa)["notifications"]) == 1
    finally:
        _cleanup([ia, ib])


# ---------------------------------------------------------------------------
# trigger: assignment create -> all students
# ---------------------------------------------------------------------------


def test_assignment_create_trigger():
    ia, ib = _institution("c"), _institution("d")
    try:
        ta = _register(ia, "ca-teacher", "instructor")
        sa = _register(ia, "ca-stud", "student")
        sb = _register(ib, "cb-stud", "student")

        r = client.post("/assignments", json={"name": "Essay 1"}, headers=_auth(ta))
        assert r.status_code == 201, r.text

        box_a = _inbox(sa)
        assert box_a["unread_count"] == 1
        n = box_a["notifications"][0]
        assert n["type"] == "ASSIGNMENT" and "Essay 1" in n["title"]
        # other institution untouched
        assert _inbox(sb)["unread_count"] == 0
    finally:
        _cleanup([ia, ib])


# ---------------------------------------------------------------------------
# trigger: marks entry -> touched students
# ---------------------------------------------------------------------------


def _marks_scaffold(tag: str) -> dict:
    db = SessionLocal()
    try:
        inst = Institution(name=f"notif-m-{tag}-{SUFFIX}")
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
        db.add_all([div, subj])
        db.commit()
        ids = {"institution_id": inst.id, "semester_id": sem.id,
               "div_id": div.id, "subj_id": subj.id}
    finally:
        db.close()
    hod = _register(ids["institution_id"], f"{tag}-hod", "hod")
    t = _register(ids["institution_id"], f"{tag}-t", "instructor")
    s = _register(ids["institution_id"], f"{tag}-s", "student")
    ids.update({"hod": hod, "t": t, "s": s, "s_id": _uid(s), "t_id": _uid(t)})
    assert client.post("/institute/teacher-subjects",
                       json={"user_id": ids["t_id"], "subject_id": ids["subj_id"],
                             "division_id": ids["div_id"]},
                       headers=_auth(hod)).status_code == 201
    assert client.post("/institute/student-enrollments",
                       json={"user_id": ids["s_id"], "semester_id": ids["semester_id"],
                             "division_id": ids["div_id"]},
                       headers=_auth(hod)).status_code == 201
    return ids


def test_marks_entry_trigger():
    s = _marks_scaffold("m1")
    try:
        c = client.post("/marks/components",
                        json={"subject_id": s["subj_id"], "name": "MST-1",
                              "max_marks": 30, "weight_pct": 30},
                        headers=_auth(s["t"])).json()
        r = client.post("/marks/entry",
                        json={"component_id": c["id"],
                              "rows": [{"user_id": s["s_id"], "marks_obtained": 24}]},
                        headers=_auth(s["t"]))
        assert r.status_code == 200, r.text
        box = _inbox(s["s"])
        assert box["unread_count"] == 1
        assert box["notifications"][0]["type"] == "MARKS"
        assert "MST-1" in box["notifications"][0]["title"]
    finally:
        _cleanup([s["institution_id"]])


# ---------------------------------------------------------------------------
# trigger: eval publish -> submitting student
# ---------------------------------------------------------------------------


def test_publish_trigger():
    iid = _institution("p")
    try:
        t = _register(iid, "pa-teacher", "instructor")
        st = _register(iid, "pa-stud", "student")
        th = _auth(t)
        db = SessionLocal()
        try:
            student = db.query(User).filter_by(
                email=f"pa-stud-{SUFFIX}@x.test").first()
            rubric = Rubric(institution_id=iid, name="R", assignment_type="essay", version=1)
            db.add(rubric)
            db.flush()
            c1 = RubricCriterion(rubric_id=rubric.id, name="C1", weight=50.0,
                                 max_score=50.0, description="d1")
            c2 = RubricCriterion(rubric_id=rubric.id, name="C2", weight=50.0,
                                 max_score=50.0, description="d2")
            db.add_all([c1, c2])
            db.flush()
            a = Assignment(institution_id=iid, name="Essay P", rubric_id=rubric.id)
            db.add(a)
            db.flush()
            sub = Submission(assignment_id=a.id, user_id=student.id,
                             file_path="dummy.pdf", status="FLAGGED")
            db.add(sub)
            db.flush()
            ev = Evaluation(submission_id=sub.id, rubric_id=rubric.id, rubric_version=1,
                            status="FLAGGED", final_score=70.0, consistency_flag=True,
                            final_feedback=[
                                {"criteria_id": c1.id, "score": 40.0, "justification": "ok"},
                                {"criteria_id": c2.id, "score": 30.0, "justification": "ok"}])
            db.add(ev)
            db.flush()
            for cid in (c1.id, c2.id):
                db.add(HumanReview(evaluation_id=ev.id, instructor_id=student.id,
                                   criteria_id=cid, action="ACCEPT"))
            db.commit()
            ev_id, sub_id, a_id = ev.id, sub.id, a.id
            rub_id, cids = rubric.id, [c1.id, c2.id]
        finally:
            db.close()

        r = client.post(f"/evaluations/{ev_id}/publish", headers=th)
        assert r.status_code == 200, r.text
        box = _inbox(st)
        assert box["unread_count"] == 1
        assert box["notifications"][0]["type"] == "EVAL_PUBLISHED"
        assert "Essay P" in box["notifications"][0]["title"]

        # cleanup eval rows (notifications wiped by _cleanup)
        db = SessionLocal()
        try:
            db.query(HumanReview).filter_by(evaluation_id=ev_id).delete(
                synchronize_session=False)
            db.query(Evaluation).filter_by(id=ev_id).delete(synchronize_session=False)
            db.query(Submission).filter_by(id=sub_id).delete(synchronize_session=False)
            db.query(Assignment).filter_by(id=a_id).delete(synchronize_session=False)
            db.query(RubricCriterion).filter(RubricCriterion.id.in_(cids)).delete(
                synchronize_session=False)
            db.query(Rubric).filter_by(id=rub_id).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()
    finally:
        _cleanup([iid])
