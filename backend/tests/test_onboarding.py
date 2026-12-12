"""Phase 15E gate: onboarding completion (division enrolment + prefs + stamp)."""
import uuid

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    Course,
    Division,
    Institution,
    NotificationPref,
    Semester,
    StudentEnrollment,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _make_hierarchy() -> tuple[str, str, str]:
    """Returns (institution_id, semester_id, division_id)."""
    db = SessionLocal()
    try:
        inst = Institution(name=f"OB-{SUFFIX}")
        db.add(inst)
        db.flush()
        course = Course(institution_id=inst.id, name="BSc CS")
        db.add(course)
        db.flush()
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add(year)
        db.flush()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1)
        db.add(sem)
        db.flush()
        div = Division(semester_id=sem.id, name="A")
        db.add(div)
        db.commit()
        return inst.id, sem.id, div.id
    finally:
        db.close()


def _make_user(inst_id: str, email: str, role: str = "student") -> tuple[str, str]:
    db = SessionLocal()
    try:
        user = User(
            institution_id=inst_id,
            name="Onboard User",
            email=email,
            password_hash=hash_password("password123"),
            role=role,
        )
        db.add(user)
        db.commit()
        user_id = user.id
    finally:
        db.close()
    token = client.post("/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]
    return user_id, token


def test_onboarding_instructor_no_division():
    inst_id, _, _ = _make_hierarchy()
    user_id, token = _make_user(inst_id, f"ob-inst-{SUFFIX}@mail.com", role="instructor")
    try:
        r = client.post(
            "/auth/onboarding/complete",
            json={"notifications_enabled": False, "email_enabled": True},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["ok"] is True

        me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
        assert me["onboarded_at"] is not None

        db = SessionLocal()
        try:
            prefs = db.query(NotificationPref).filter_by(user_id=user_id).first()
            assert prefs is not None
            assert prefs.inapp_enabled is False
            assert prefs.email_enabled is True
        finally:
            db.close()
    finally:
        db = SessionLocal()
        try:
            db.query(NotificationPref).filter_by(user_id=user_id).delete()
            db.query(User).filter_by(id=user_id).delete()
            db.query(Division).filter(Division.semester_id.in_(
                db.query(Semester.id).filter(Semester.course_id.in_(
                    db.query(Course.id).filter_by(institution_id=inst_id))))).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.course_id.in_(
                db.query(Course.id).filter_by(institution_id=inst_id))).delete(synchronize_session=False)
            db.query(AcademicYear).filter_by(institution_id=inst_id).delete()
            db.query(Course).filter_by(institution_id=inst_id).delete()
            db.query(Institution).filter_by(id=inst_id).delete()
            db.commit()
        finally:
            db.close()


def test_onboarding_student_with_division_creates_enrollment():
    inst_id, sem_id, div_id = _make_hierarchy()
    user_id, token = _make_user(inst_id, f"ob-stu-{SUFFIX}@mail.com", role="student")
    try:
        r = client.post(
            "/auth/onboarding/complete",
            json={"division_id": div_id, "notifications_enabled": True},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text

        db = SessionLocal()
        try:
            enr = db.query(StudentEnrollment).filter_by(user_id=user_id).first()
            assert enr is not None
            assert enr.division_id == div_id
            assert enr.semester_id == sem_id
        finally:
            db.close()
    finally:
        db = SessionLocal()
        try:
            db.query(StudentEnrollment).filter_by(user_id=user_id).delete()
            db.query(NotificationPref).filter_by(user_id=user_id).delete()
            db.query(User).filter_by(id=user_id).delete()
            db.query(Division).filter(Division.semester_id.in_(
                db.query(Semester.id).filter(Semester.course_id.in_(
                    db.query(Course.id).filter_by(institution_id=inst_id))))).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.course_id.in_(
                db.query(Course.id).filter_by(institution_id=inst_id))).delete(synchronize_session=False)
            db.query(AcademicYear).filter_by(institution_id=inst_id).delete()
            db.query(Course).filter_by(institution_id=inst_id).delete()
            db.query(Institution).filter_by(id=inst_id).delete()
            db.commit()
        finally:
            db.close()


def test_onboarding_foreign_division_rejected():
    inst_id_a, _, _ = _make_hierarchy()
    # Second institution with its own division.
    db = SessionLocal()
    try:
        inst_b = Institution(name=f"OBB-{SUFFIX}")
        db.add(inst_b)
        db.flush()
        course = Course(institution_id=inst_b.id, name="BSc IT")
        db.add(course)
        db.flush()
        year = AcademicYear(institution_id=inst_b.id, name="2026-27")
        db.add(year)
        db.flush()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1)
        db.add(sem)
        db.flush()
        div_b = Division(semester_id=sem.id, name="B")
        db.add(div_b)
        db.commit()
        inst_b_id, div_b_id = inst_b.id, div_b.id
    finally:
        db.close()

    user_id, token = _make_user(inst_id_a, f"ob-x-{SUFFIX}@mail.com", role="student")
    try:
        r = client.post(
            "/auth/onboarding/complete",
            json={"division_id": div_b_id},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 404
    finally:
        db = SessionLocal()
        try:
            db.query(NotificationPref).filter_by(user_id=user_id).delete()
            db.query(User).filter_by(id=user_id).delete()
            both = [inst_id_a, inst_b_id]
            db.query(Division).filter(Division.semester_id.in_(
                db.query(Semester.id).filter(Semester.course_id.in_(
                    db.query(Course.id).filter(Course.institution_id.in_(both)))))).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.course_id.in_(
                db.query(Course.id).filter(Course.institution_id.in_(both)))).delete(synchronize_session=False)
            db.query(AcademicYear).filter(AcademicYear.institution_id.in_(both)).delete(synchronize_session=False)
            db.query(Course).filter(Course.institution_id.in_(both)).delete(synchronize_session=False)
            db.query(Institution).filter(Institution.id.in_(both)).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()


def test_onboarding_requires_auth():
    r = client.post("/auth/onboarding/complete", json={})
    assert r.status_code in (401, 403)
