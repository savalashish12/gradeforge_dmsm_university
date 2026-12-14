"""P8/P9: admin security-audit log reader."""
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import require_roles
from app.core.database import get_db
from app.models.models import AuditLog, User

router = APIRouter(tags=["audit"])


@router.get("/audit/log")
def audit_log(
    actor_id: str | None = None,
    action: str | None = None,
    target_type: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = 100,
    offset: int = 0,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).filter_by(institution_id=user.institution_id)
    if actor_id:
        q = q.filter_by(actor_id=actor_id)
    if action:
        q = q.filter_by(action=action)
    if target_type:
        q = q.filter_by(target_type=target_type)
    if date_from:
        q = q.filter(AuditLog.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        q = q.filter(AuditLog.created_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=timezone.utc))
    limit = max(1, min(limit, 500))
    offset = max(0, offset)
    rows = q.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit).all()
    names = {}
    if rows:
        ids = {r.actor_id for r in rows}
        names = {u.id: u.name for u in db.query(User).filter(User.id.in_(ids)).all()}
    return [
        {
            "id": r.id, "actor_id": r.actor_id, "actor_name": names.get(r.actor_id, ""),
            "action": r.action, "target_type": r.target_type, "target_id": r.target_id,
            "detail": r.detail,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]
