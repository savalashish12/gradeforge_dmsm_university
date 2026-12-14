"""P1 gate: weights=100 publish gate, visibility, SGPA/CGPA/backlogs, edit-after-publish reason."""
import uuid

from fastapi.testclient import TestClient

from app.core.auth import hash_password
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
from app.services.marks_engine import cgpa, grade_for, pass_mark, term_result

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_user(db, inst_id, who, role):
    u = User(
        institution_id=inst_id, name=who, email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role,
        is_active=True, approval_status="approved",
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def _login(user):
    r = client.post("/auth/login", json={"email": user.email, "password": "secret123"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _scaffold(tag):
    db = SessionLocal()
    try:
        inst = Institution(name=f"p1-{tag}-{SUFFIX}")
        db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="Dept", code="D"); db.add(dept); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC", wing="ug", term_type="semester")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, year]); db.commit()
        sem1 = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1); db.add(sem1); db.commit()
        sem2 = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 2", number=2); db.add(sem2); db.commit()
        div1 = Division(semester_id=sem1.id, name="A"); div2 = Division(semester_id=sem2.id, name="A")
        sub_a = Subject(semester_id=sem1.id, name="SubA", code="A", credits=4)
        sub_b = Subject(semester_id=sem1.id, name="SubB", code="B", credits=2)
        sub_bad = Subject(semester_id=sem1.id, name="SubBad", code="BAD", credits=4)
        sub_c = Subject(semester_id=sem2.id, name="SubC", code="C", credits=4)
        db.add_all([div1, div2, sub_a, sub_b, sub_bad, sub_c]); db.commit()
        teacher = _mk_user(db, inst.id, f"{tag}-teacher", "instructor")
        student = _mk_user(db, inst.id, f"{tag}-student", "student")
        for subj, div in [(sub_a, div1), (sub_b, div1), (sub_bad, div1), (sub_c, div2)]:
            db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=subj.id, division_id=div.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=student.id, semester_id=sem1.id, division_id=div1.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=student.id, semester_id=sem2.id, division_id=div2.id))
        comps = {}
        for key, subj, weight in [("a", sub_a, 100), ("b", sub_b, 100), ("bad", sub_bad, 50), ("c", sub_c, 100)]:
            comp = MarkComponent(institution_id=inst.id, subject_id=subj.id, name="Exam", max_marks=100, weight_pct=weight, component_type="external")
            db.add(comp); db.flush(); comps[key] = comp.id
        db.commit()
        return {
            "inst": inst.id, "teacher": _login(teacher), "student": _login(student),
            "student_id": student.id, "div1": div1.id, "div2": div2.id,
            "sub_a": sub_a.id, "sub_b": sub_b.id, "sub_bad": sub_bad.id, "sub_c": sub_c.id,
            "comp": comps,
        }
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        db.query(ResultPublication).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        mark_ids = [m.id for m in db.query(Mark).filter_by(institution_id=inst_id).all()]
        if mark_ids:
            db.query(MarkChangelog).filter(MarkChangelog.mark_id.in_(mark_ids)).delete(synchronize_session=False)
        db.query(Mark).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(MarkComponent).filter_by(institution_id=inst_id).delete(synchronize_session=False)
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


def _enter(s, comp_key, marks, reason=None):
    body = {"component_id": s["comp"][comp_key], "rows": [{"user_id": s["student_id"], "marks_obtained": marks}]}
    if reason is not None:
        body["reason"] = reason
    return client.post("/marks/entry", json=body, headers=_auth(s["teacher"]))


def _publish(s, sub_key, div_key):
    return client.post("/marks/publish", json={"subject_id": s[sub_key], "division_id": s[div_key]}, headers=_auth(s["teacher"]))


def test_engine_sgpa_cgpa_backlog():
    assert grade_for(80, "ug") == {"grade": "A+", "points": 9.0}
    assert grade_for(80, "junior")["points"] is None
    assert pass_mark("junior") == 35 and pass_mark("ug") == 40
    tr = term_result([{"pct": 80, "credits": 4}, {"pct": 50, "credits": 2}], "ug")
    assert tr["sgpa"] == 8.0 and tr["result"] == "Pass" and tr["failed"] == []
    tr2 = term_result([{"pct": 80, "credits": 4}, {"pct": 30, "credits": 4}], "ug")
    assert tr2["failed"] == [1] and tr2["result"] == "Fail"
    assert cgpa([{"pct": 80, "credits": 4}, {"pct": 50, "credits": 2}, {"pct": 30, "credits": 4}], "ug") == 4.8
    assert cgpa([{"pct": 90, "credits": 4}], "junior") is None


def test_publish_gate_and_student_visibility():
    s = _scaffold("gate")
    try:
        assert _enter(s, "a", 80).status_code == 200
        assert _enter(s, "b", 50).status_code == 200
        r = client.get("/marks/mine", headers=_auth(s["student"]))
        assert r.json()["subjects"] == []

        r = _publish(s, "sub_bad", "div1")
        assert r.status_code == 400 and "100" in r.json()["detail"]

        assert _publish(s, "sub_a", "div1").status_code == 201
        assert _publish(s, "sub_b", "div1").status_code == 201

        r = client.get("/marks/mine", headers=_auth(s["student"]))
        assert sorted(v["subject_name"] for v in r.json()["subjects"]) == ["SubA", "SubB"]

        r = client.get("/marks/mine/transcript", headers=_auth(s["student"]))
        j = r.json()
        assert j["cgpa"] == 8.0 and j["backlog_count"] == 0
        assert j["terms"][0]["sgpa"] == 8.0 and j["terms"][0]["result"] == "Pass"
    finally:
        _wipe(s["inst"])


def test_edit_after_publish_reason_cgpa_backlog_and_cross_institution():
    s = _scaffold("edit")
    try:
        assert _enter(s, "a", 80).status_code == 200
        assert _enter(s, "b", 50).status_code == 200
        assert _enter(s, "c", 30).status_code == 200
        assert _publish(s, "sub_a", "div1").status_code == 201
        assert _publish(s, "sub_b", "div1").status_code == 201
        assert _publish(s, "sub_c", "div2").status_code == 201

        r = _enter(s, "a", 85)
        assert r.status_code == 400 and "reason" in r.json()["detail"]
        r = _enter(s, "a", 85, reason="correction")
        assert r.status_code == 200
        db = SessionLocal()
        try:
            cl = db.query(MarkChangelog).order_by(MarkChangelog.created_at.desc()).first()
            assert cl.reason == "correction"
        finally:
            db.close()

        r = client.get("/marks/mine/transcript", headers=_auth(s["student"]))
        j = r.json()
        assert j["cgpa"] == 5.2
        assert j["backlog_count"] == 1 and j["backlogs"][0]["subject_name"] == "SubC"

        other = _scaffold("other")
        try:
            r = client.get(f"/marks/class/{s['div1']}/result-analysis", headers=_auth(other["teacher"]))
            assert r.status_code == 404
        finally:
            _wipe(other["inst"])
    finally:
        _wipe(s["inst"])
