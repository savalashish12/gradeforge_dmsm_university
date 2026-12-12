"""Notification inbox routes (Phase 12). Users see ONLY their own rows."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.models import Notification, User

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _out(n: Notification) -> dict:
    return {
        "id": n.id,
        "title": n.title,
        "message": n.message,
        "type": n.type,
        "is_read": n.is_read,
        "link": n.link,
        "created_at": n.created_at.isoformat() if n.created_at else None,
    }


def _own(db: Session, nid: str, user: User) -> Notification:
    n = db.get(Notification, nid)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notification not found")
    return n


@router.get("")
def list_notifications(
    unread_only: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notification).filter_by(user_id=user.id)
    if unread_only:
        q = q.filter_by(is_read=False)
    rows = q.order_by(Notification.created_at.desc()).all()
    unread = db.query(Notification).filter_by(user_id=user.id, is_read=False).count()
    return {"notifications": [_out(n) for n in rows], "unread_count": unread}


@router.patch("/{nid}/read")
def mark_read(nid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = _own(db, nid, user)
    n.is_read = True
    db.commit()
    return _out(n)


@router.patch("/read-all")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    count = (
        db.query(Notification)
        .filter_by(user_id=user.id, is_read=False)
        .update({"is_read": True})
    )
    db.commit()
    return {"marked": count}


@router.delete("/{nid}", status_code=204)
def delete_notification(
    nid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    n = _own(db, nid, user)
    db.delete(n)
    db.commit()
