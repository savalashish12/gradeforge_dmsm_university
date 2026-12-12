"""Gap-fill gate: marks changelog read + attendance per-subject summary."""
import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    AttendanceRecord,
    AttendanceSession,
    Course,
    Division,
    Institution,
    Mark,
    MarkChangelog,
    MarkComponent,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _login(email: str) -> str:
    return client.post("/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def _seed() -> dict:
    db = SessionLocal()
    try:
        inst = Institution(name=f"GC-{SUFFIX}")
        db.add(inst)
        db.flush()
        mk = lambda role, email: User(institution_id=inst.id, name=role, email=email,
                                     password_hash=hash_password("password123"), role=role)
        teacher = mk("instructor", f"gt-{SUFFIX}@mail.com")
        student = mk("student", f"gs-{SUFFIX}@mail.com")
        db.add_all([teacher, student])
        db.flush()
        course = Course(institution_id=inst.id, name="BSc CS")
        db.add(course)
        db.flush()
        year = AcademicYear(institution_id=inst.id, name="2026-27")
        db.add(year)
        db.flush()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1)
        db.add(sem)
        db.flush()
        div = Division(semester_id=sem.id, name="A")
        db.add(div)
        db.flush()
        subj = Subject(semester_id=sem.id, name="DBMS")
        db.add(subj)
        db.flush()
        db.add(TeacherSubject(institution_id=inst.id, user_id=teacher.id, subject_id=subj.id, division_id=div.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=student.id, semester_id=sem.id, division_id=div.id))
        comp = MarkComponent(institution_id=inst.id, subject_id=subj.id, name="MST-1", max_marks=30, weight_pct=100.0)
        db.add(comp)
        db.flush()
        mark = Mark(institution_id=inst.id, component_id=comp.id, user_id=student.id,
                    marks_obtained=24, recorded_by=teacher.id)
        db.add(mark)
        db.flush()
        cl1 = MarkChangelog(mark_id=mark.id, action="CREATE", old_value=None, new_value=24, changed_by=teacher.id)
        cl2 = MarkChangelog(mark_id=mark.id, action="UPDATE", old_value=24, new_value=26, changed_by=teacher.id)
        db.add_all([cl1, cl2])
        db.flush()

        now = datetime.now(timezone.utc)
        s1 = AttendanceSession(institution_id=inst.id, subject_id=subj.id, division_id=div.id,
                               created_by=teacher.id, session_type="ENTRY", session_date=date.today(),
                               started_at=now, is_active=False)
        s2 = AttendanceSession(institution_id=inst.id, subject_id=subj.id, division_id=div.id,
                               created_by=teacher.id, session_type="EXIT", session_date=date.today(),
                               started_at=now, is_active=False)
        s3 = AttendanceSession(institution_id=inst.id, subject_id=subj.id, division_id=div.id,
                               created_by=teacher.id, session_type="ENTRY",
                               session_date=date.today() - timedelta(days=1))
        db.add_all([s1, s2, s3])  # s3 never started -> excluded from totals
        db.flush()
        db.add(AttendanceRecord(institution_id=inst.id, session_id=s1.id, user_id=student.id, status="PRESENT"))
        db.commit()
        return {"inst": inst.id, "teacher": teacher.id, "student": student.id,
                "subject": subj.id, "sessions": [s1.id, s2.id, s3.id]}
    finally:
        db.close()


def _wipe(ids: dict):
    db = SessionLocal()
    try:
        db.query(AttendanceRecord).filter(AttendanceRecord.session_id.in_(ids["sessions"])).delete(synchronize_session=False)
        db.query(AttendanceSession).filter(AttendanceSession.id.in_(ids["sessions"])).delete(synchronize_session=False)
        db.query(MarkChangelog).filter(MarkChangelog.mark_id.in_(
            db.query(Mark.id).filter(Mark.user_id == ids["student"]))).delete(synchronize_session=False)
        db.query(Mark).filter_by(user_id=ids["student"]).delete()
        db.query(MarkComponent).filter_by(subject_id=ids["subject"]).delete()
        db.query(TeacherSubject).filter_by(user_id=ids["teacher"]).delete()
        db.query(StudentEnrollment).filter_by(user_id=ids["student"]).delete()
        db.query(Subject).filter_by(id=ids["subject"]).delete()
        db.query(Division).filter(Division.semester_id.in_(
            db.query(Semester.id).filter(Semester.course_id.in_(
                db.query(Course.id).filter_by(institution_id=ids["inst"]))))).delete(synchronize_session=False)
        db.query(Semester).filter(Semester.course_id.in_(
            db.query(Course.id).filter_by(institution_id=ids["inst"]))).delete(synchronize_session=False)
        db.query(AcademicYear).filter_by(institution_id=ids["inst"]).delete()
        db.query(Course).filter_by(institution_id=ids["inst"]).delete()
        db.query(User).filter(User.id.in_([ids["teacher"], ids["student"]])).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=ids["inst"]).delete()
        db.commit()
    finally:
        db.close()


def test_changelog_lists_entries_newest_first():
    ids = _seed()
    try:
        token = _login(f"gt-{SUFFIX}@mail.com")
        r = client.get(f"/marks/changelog?subject_id={ids['subject']}", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["subject_name"] == "DBMS"
        assert len(data["entries"]) == 2
        first, second = data["entries"]
        assert first["action"] == "UPDATE" and first["old_value"] == 24 and first["new_value"] == 26
        assert second["action"] == "CREATE" and second["old_value"] is None
        assert first["student_name"] == "student"
        assert first["component_name"] == "MST-1"
        assert first["changed_by"] == "instructor"
    finally:
        _wipe(ids)


def test_changelog_student_forbidden_and_unknown_subject():
    ids = _seed()
    try:
        stu = _login(f"gs-{SUFFIX}@mail.com")
        assert client.get(f"/marks/changelog?subject_id={ids['subject']}",
                          headers={"Authorization": f"Bearer {stu}"}).status_code == 403
        tea = _login(f"gt-{SUFFIX}@mail.com")
        assert client.get("/marks/changelog?subject_id=00000000-0000-0000-0000-000000000000",
                          headers={"Authorization": f"Bearer {tea}"}).status_code in (403, 404)
    finally:
        _wipe(ids)


def test_attendance_summary_math():
    ids = _seed()
    try:
        token = _login(f"gs-{SUFFIX}@mail.com")
        r = client.get("/attendance/summary", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        subjects = r.json()["subjects"]
        assert len(subjects) == 1
        row = subjects[0]
        assert row["subject_name"] == "DBMS"
        assert row["present"] == 1 and row["total"] == 2  # unstarted s3 excluded
        assert row["pct"] == 50.0
    finally:
        _wipe(ids)


def test_attendance_summary_isolation_and_student_guard():
    ids = _seed()
    try:
        # Staff can view a student in their institution.
        tea = _login(f"gt-{SUFFIX}@mail.com")
        r = client.get(f"/attendance/summary?user_id={ids['student']}", headers={"Authorization": f"Bearer {tea}"})
        assert r.status_code == 200
        assert r.json()["user_id"] == ids["student"]

        # Students cannot view others.
        stu = _login(f"gs-{SUFFIX}@mail.com")
        forbidden = client.get(f"/attendance/summary?user_id={ids['teacher']}", headers={"Authorization": f"Bearer {stu}"})
        assert forbidden.status_code == 403

        # Unknown user -> 404.
        ghost = client.get("/attendance/summary?user_id=00000000-0000-0000-0000-000000000000",
                           headers={"Authorization": f"Bearer {tea}"})
        assert ghost.status_code == 404
    finally:
        _wipe(ids)
