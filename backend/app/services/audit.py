"""Audit-log writer (P8/P9): single choke point, caller commits."""
from sqlalchemy.orm import Session

from app.models.models import AuditLog, User


def write_audit(
    db: Session,
    actor: User,
    action: str,
    target_type: str,
    target_id: str | None = None,
    detail: dict | None = None,
) -> AuditLog:
    row = AuditLog(
        institution_id=actor.institution_id, actor_id=actor.id, action=action,
        target_type=target_type, target_id=str(target_id) if target_id else None, detail=detail,
    )
    db.add(row)
    db.flush()
    return row
