"""Department scoping for HODs (Phase 14 security audit).

- admin                    : unrestricted inside their institution.
- hod WITHOUT department   : unrestricted (legacy / principal-level HOD).
- hod WITH department_id   : only their department's subjects/classes.
- instructor / student     : handled by assignment/enrollment guards elsewhere.

A subject belongs to a HOD's scope when its own department_id matches, or
when it has no department and its course's department matches (service
subjects taught into another department's course stay with their owner).
"""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.models import Course, Division, Semester, Subject, User


def hod_department_id(user: User) -> str | None:
    if user.role == "hod" and user.department_id:
        return user.department_id
    return None


def allowed_subject_ids(db: Session, user: User) -> set[str] | None:
    """None = unrestricted. Otherwise the subject ids this HOD may touch."""
    dept = hod_department_id(user)
    if dept is None:
        return None
    courses = db.query(Course).filter(Course.institution_id == user.institution_id).all()
    course_dept = {c.id: c.department_id for c in courses}
    sems = db.query(Semester).filter(
        Semester.course_id.in_(course_dept) if course_dept else False
    ).all()
    sem_course = {s.id: s.course_id for s in sems}
    subjects = (
        db.query(Subject)
        .join(Semester, Semester.id == Subject.semester_id)
        .join(Course, Course.id == Semester.course_id)
        .filter(Course.institution_id == user.institution_id)
        .all()
    )
    out = set()
    for s in subjects:
        if s.department_id == dept:
            out.add(s.id)
        elif not s.department_id and course_dept.get(sem_course.get(s.semester_id)) == dept:
            out.add(s.id)
    return out


def allowed_division_ids(db: Session, user: User) -> set[str] | None:
    """None = unrestricted. Otherwise divisions whose course is the HOD's."""
    dept = hod_department_id(user)
    if dept is None:
        return None
    courses = db.query(Course).filter(
        Course.institution_id == user.institution_id,
        Course.department_id == dept,
    ).all()
    course_ids = {c.id for c in courses}
    if not course_ids:
        return set()
    sem_ids = {
        s.id for s in db.query(Semester).filter(Semester.course_id.in_(course_ids)).all()
    }
    if not sem_ids:
        return set()
    return {
        d.id for d in db.query(Division).filter(Division.semester_id.in_(sem_ids)).all()
    }


def require_subject_in_scope(db: Session, subject_id: str, user: User) -> None:
    if user.role != "hod":
        return
    allowed = allowed_subject_ids(db, user)
    if allowed is not None and subject_id not in allowed:
        raise HTTPException(403, "HOD cannot manage another department's subjects")


def require_division_in_scope(db: Session, division_id: str, user: User) -> None:
    if user.role != "hod":
        return
    allowed = allowed_division_ids(db, user)
    if allowed is not None and division_id not in allowed:
        raise HTTPException(403, "HOD cannot manage another department's classes")
