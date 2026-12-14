"""P4 gate: evaluate_all (injected clock), dry-run, dedupe, prefs-off, digests, log scope, guardian."""
import re
import uuid
from datetime import date, datetime, timezone

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    AlertLog,
    Assignment,
    AttendanceRecord,
    AttendanceSession,
    Course,
    Department,
    Division,
    Institution,
    Mark,
    MarkComponent,
    Notification,
    NotificationPref,
    Semester,
    StudentEnrollment,
    Subject,
    Submission,
    TeacherSubject,
    User,
)
from app.services.alerts import evaluate_all, period_key, run_alerts

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]
NOW = datetime(2026, 12, 7, 10, 0, tzinfo=timezone.utc)


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_user(db, inst_id, who, role, dept_id=None, guardian=None):
    u = User(
        institution_id=inst_id, name=who.title(), email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, department_id=dept_id,
        guardian_email=guardian, is_active=True, approval_status="approved",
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
        inst = Institution(name=f"p4-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="UG", code="UG"); db.add(dept); db.commit()
        dept_jr = Department(institution_id=inst.id, name="Junior", code="JR"); db.add(dept_jr); db.commit()
        dept2 = Department(institution_id=inst.id, name="Other", code="OT"); db.add(dept2); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC", wing="ug", term_type="semester")
        jcourse = Course(institution_id=inst.id, department_id=dept_jr.id, name="HSC", code="HSC", wing="junior", term_type="annual")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, jcourse, year]); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1); db.add(sem); db.commit()
        jsem = Semester(academic_year_id=year.id, course_id=jcourse.id, name="Annual", number=1); db.add(jsem); db.commit()
        div = Division(semester_id=sem.id, name="A"); jdiv = Division(semester_id=jsem.id, name="J-A")
        sub_a = Subject(semester_id=sem.id, name="SubA", code="A", credits=4)
        sub_b = Subject(semester_id=sem.id, name="SubB", code="B", credits=4)
        jsub = Subject(semester_id=jsem.id, name="JrSub", code="JR", credits=4)
        db.add_all([div, jdiv, sub_a, sub_b, jsub]); db.commit()

        teacher = _mk_user(db, inst.id, f"{tag}-teacher", "instructor", dept_id=dept.id)
        teacher2 = _mk_user(db, inst.id, f"{tag}-teacher2", "instructor", dept_id=dept.id)
        hod = _mk_user(db, inst.id, f"{tag}-hod", "hod", dept_id=dept.id)
        hod_other = _mk_user(db, inst.id, f"{tag}-hod2", "hod", dept_id=dept2.id)
        admin = _mk_user(db, inst.id, f"{tag}-admin", "admin")
        weak = _mk_user(db, inst.id, f"{tag}-weak", "student")
        strong = _mk_user(db, inst.id, f"{tag}-strong", "student")
        junior = _mk_user(db, inst.id, f"{tag}-junior", "student", guardian="guardian@family.test")

        db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=sub_a.id, division_id=div.id))
        db.add(TeacherSubject(institution_id=inst.id, user_id=teacher2.id, subject_id=sub_b.id, division_id=div.id))
        for stu in (weak, strong):
            db.add(StudentEnrollment(institution_id=inst.id, user_id=stu.id, semester_id=sem.id, division_id=div.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=junior.id, semester_id=jsem.id, division_id=jdiv.id))

        for subj, weak_m, strong_m in ((sub_a, 30, 90), (sub_b, 90, 90)):
            comp = MarkComponent(institution_id=inst.id, subject_id=subj.id, name="Exam", max_marks=100, weight_pct=100, component_type="external")
            db.add(comp); db.flush()
            db.add(Mark(institution_id=inst.id, component_id=comp.id, user_id=weak.id, marks_obtained=weak_m, recorded_by=teacher.id))
            db.add(Mark(institution_id=inst.id, component_id=comp.id, user_id=strong.id, marks_obtained=strong_m, recorded_by=teacher.id))

        assigns = []
        for i in (1, 2):
            a = Assignment(institution_id=inst.id, name=f"A{i}"); db.add(a); db.flush(); assigns.append(a)
        for a in assigns:
            db.add(Submission(assignment_id=a.id, user_id=strong.id, file_path="x.pdf", status="DONE"))

        for i in range(4):
            sess = AttendanceSession(institution_id=inst.id, subject_id=sub_a.id, division_id=div.id,
                                     created_by=teacher.id, session_type="ENTRY", session_date=date(2026, 1, i + 1))
            db.add(sess); db.flush()
            if i < 1:
                db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=weak.id, status="PRESENT"))
            db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=strong.id, status="PRESENT"))
        for i in range(4):
            sess = AttendanceSession(institution_id=inst.id, subject_id=jsub.id, division_id=jdiv.id,
                                     created_by=teacher.id, session_type="ENTRY", session_date=date(2026, 2, i + 1))
            db.add(sess); db.flush()
            if i < 1:
                db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id, user_id=junior.id, status="PRESENT"))
        db.commit()
        return {
            "inst": inst.id, "weak_id": weak.id, "strong_id": strong.id, "junior_id": junior.id,
            "weak_email": weak.email, "teacher_email": teacher.email, "teacher2_email": teacher2.email,
            "hod_email": hod.email,
            "tok": {"admin": _login(admin), "hod": _login(hod), "hod_other": _login(hod_other),
                    "teacher": _login(teacher), "weak": _login(weak)},
        }
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        db.query(AlertLog).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        mark_ids = [m.id for m in db.query(Mark).filter_by(institution_id=inst_id).all()]
        if mark_ids:
            from app.models.models import MarkChangelog
            db.query(MarkChangelog).filter(MarkChangelog.mark_id.in_(mark_ids)).delete(synchronize_session=False)
        db.query(Mark).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(MarkComponent).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sess_ids = [s.id for s in db.query(AttendanceSession).filter_by(institution_id=inst_id).all()]
        if sess_ids:
            db.query(AttendanceRecord).filter(AttendanceRecord.session_id.in_(sess_ids)).delete(synchronize_session=False)
            db.query(AttendanceSession).filter(AttendanceSession.id.in_(sess_ids)).delete(synchronize_session=False)
        user_ids = [u.id for u in db.query(User).filter_by(institution_id=inst_id).all()]
        if user_ids:
            db.query(Submission).filter(Submission.user_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(NotificationPref).filter(NotificationPref.user_id.in_(user_ids)).delete(synchronize_session=False)
        db.query(Assignment).filter_by(institution_id=inst_id).delete(synchronize_session=False)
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


def test_evaluate_all_injected_clock():
    s = _scaffold("eval")
    try:
        db = SessionLocal()
        try:
            due = evaluate_all(db, NOW)
        finally:
            db.close()
        period = period_key(NOW)
        assert re.fullmatch(r"\d{4}-W\d{2}", period)
        by_student = {}
        for a in due:
            assert a["period_key"] == period
            by_student.setdefault(a["student_id"], set()).add(a["alert_type"])
        assert by_student[s["weak_id"]] == {"low_attendance", "low_marks", "low_composite", "missing_submissions"}
        assert s["strong_id"] not in by_student
        assert "low_attendance" in by_student[s["junior_id"]]
    finally:
        _wipe(s["inst"])


def test_dry_run_sends_nothing_and_dedupes(monkeypatch):
    s = _scaffold("dry")
    sent = []
    monkeypatch.setattr("app.services.alerts._send_email", lambda to, subj, text, html: sent.append(to) or True)
    try:
        db = SessionLocal()
        try:
            before_notif = db.query(Notification).filter_by(user_id=s["weak_id"]).count()
            r1 = run_alerts(db, now=NOW, dry_run=True)
            assert r1["dry_run"] is True and r1["due"] >= 4
            rows1 = db.query(AlertLog).filter_by(institution_id=s["inst"]).count()
            assert rows1 > 0
            assert db.query(Notification).filter_by(user_id=s["weak_id"]).count() == before_notif
            r2 = run_alerts(db, now=NOW, dry_run=True)
            assert r2["skipped"] >= 1
            assert db.query(AlertLog).filter_by(institution_id=s["inst"]).count() == rows1
        finally:
            db.close()
        assert sent == []
    finally:
        _wipe(s["inst"])


def test_real_run_digests_prefs_off_and_guardian(monkeypatch):
    s = _scaffold("real")
    sent = []
    def fake_send(to, subj, text, html):
        sent.append((to, subj, text))
        return True
    monkeypatch.setattr("app.services.alerts._send_email", fake_send)
    try:
        db = SessionLocal()
        try:
            db.add(NotificationPref(institution_id=s["inst"], user_id=s["weak_id"], email_enabled=False))
            db.commit()
            r = run_alerts(db, now=NOW, dry_run=False)
            assert r["emails_sent"] >= 3
            db2_count = db.query(Notification).filter_by(user_id=s["weak_id"]).count()
            assert db2_count >= 1
        finally:
            db.close()
        tos = [t for t, _, _ in sent]
        assert s["weak_email"] not in tos
        assert tos.count(s["teacher_email"]) == 1
        assert tos.count(s["teacher2_email"]) == 1
        assert tos.count(s["hod_email"]) == 1
        assert tos.count("guardian@family.test") == 1
    finally:
        _wipe(s["inst"])


def test_log_scope_and_guardian_endpoint():
    s = _scaffold("log")
    try:
        db = SessionLocal()
        try:
            run_alerts(db, now=NOW, dry_run=True)
        finally:
            db.close()
        admin_rows = client.get("/alerts/log", headers=_auth(s["tok"]["admin"])).json()
        assert any(r["student_id"] == s["weak_id"] for r in admin_rows)
        hod_rows = client.get("/alerts/log", headers=_auth(s["tok"]["hod"])).json()
        assert any(r["student_id"] == s["weak_id"] for r in hod_rows)
        assert all(r["student_id"] != s["junior_id"] for r in hod_rows)
        other_rows = client.get("/alerts/log", headers=_auth(s["tok"]["hod_other"])).json()
        assert other_rows == []
        r = client.patch(f"/users/{s['weak_id']}/guardian-email", json={"guardian_email": "mom@test.in"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 200 and r.json()["guardian_email"] == "mom@test.in"
        r = client.patch(f"/users/{s['weak_id']}/guardian-email", json={"guardian_email": "x@test.in"}, headers=_auth(s["tok"]["hod_other"]))
        assert r.status_code == 403
    finally:
        _wipe(s["inst"])
