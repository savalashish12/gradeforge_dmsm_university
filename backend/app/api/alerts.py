"""P4 alert endpoints: manual run, scoped log, guardian-email editor."""
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.models.models import (
    AlertLog,
    Course,
    Semester,
    StudentEnrollment,
    TeacherSubject,
    User,
)
from app.services.alerts import run_alerts
from app.services.audit import write_audit

router = APIRouter(tags=["alerts"])


@router.post("/alerts/run-now")
def run_now(dry_run: bool | None = None, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return run_alerts(db, dry_run=dry_run)


def _hod_student_ids(db: Session, hod: User) -> set[str]:
    if not hod.department_id:
        return set()
    sem_ids = [
        s.id for s in db.query(Semester).join(Course)
        .filter(Course.department_id == hod.department_id, Course.institution_id == hod.institution_id).all()
    ]
    if not sem_ids:
        return set()
    return {
        e.user_id for e in db.query(StudentEnrollment)
        .filter(StudentEnrollment.semester_id.in_(sem_ids)).all()
    }


@router.get("/alerts/log")
def alert_log(
    alert_type: str | None = None,
    status: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = 100,
    offset: int = 0,
    user: User = Depends(require_roles("admin", "hod", "instructor")),
    db: Session = Depends(get_db),
):
    q = db.query(AlertLog).filter_by(institution_id=user.institution_id)
    if user.role == "hod":
        ids = _hod_student_ids(db, user)
        q = q.filter(AlertLog.student_id.in_(ids) if ids else AlertLog.student_id == "")
    elif user.role == "instructor":
        div_ids = {ts.division_id for ts in db.query(TeacherSubject).filter_by(user_id=user.id).all()}
        ids = {
            e.user_id for e in db.query(StudentEnrollment)
            .filter(StudentEnrollment.division_id.in_(div_ids)).all()
        } if div_ids else set()
        q = q.filter(AlertLog.student_id.in_(ids) if ids else AlertLog.student_id == "")
    if alert_type:
        q = q.filter_by(alert_type=alert_type)
    if status:
        q = q.filter_by(status=status)
    if date_from:
        q = q.filter(AlertLog.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        q = q.filter(AlertLog.created_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=timezone.utc))
    limit = max(1, min(limit, 500))
    offset = max(0, offset)
    rows = q.order_by(AlertLog.created_at.desc()).offset(offset).limit(limit).all()
    names = {}
    if rows:
        ids = {r.student_id for r in rows}
        names = {u.id: u.name for u in db.query(User).filter(User.id.in_(ids)).all()}
    return [
        {
            "id": r.id, "student_id": r.student_id, "student_name": names.get(r.student_id, ""),
            "alert_type": r.alert_type, "period_key": r.period_key, "channel": r.channel,
            "status": r.status, "detail": r.detail,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


class GuardianEmailIn(BaseModel):
    guardian_email: str | None = None


@router.patch("/users/{user_id}/guardian-email")
def set_guardian_email(
    user_id: str,
    body: GuardianEmailIn,
    user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(404, "User not found")
    if user.role == "hod" and target.id not in _hod_student_ids(db, user):
        raise HTTPException(403, "Student is outside your department")
    email = (body.guardian_email or "").strip() or None
    if email is not None and "@" not in email:
        raise HTTPException(400, "Invalid guardian email")
    target.guardian_email = email
    write_audit(db, user, "guardian_email_update", "user", target.id, {"guardian_email": email})
    db.commit()
    return {"ok": True, "id": target.id, "guardian_email": target.guardian_email}
