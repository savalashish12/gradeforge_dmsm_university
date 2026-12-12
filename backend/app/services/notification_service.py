"""Notification service (Phase 12). Single choke point for inbox writes.

Triggers call notify() — never insert Notification rows anywhere else, so the
audit of "who gets told what" stays in one file.
"""

from sqlalchemy.orm import Session

from app.models.models import Notification, User

TYPES = ("INFO", "ASSIGNMENT", "MARKS", "EVAL_PUBLISHED", "EVAL_FLAGGED")


def notify(
    db: Session,
    user_id: str,
    title: str,
    message: str = "",
    ntype: str = "INFO",
    link: str | None = None,
) -> Notification:
    """Create one inbox row. Derives institution from the user; raises
    ValueError for unknown users (callers treat as programmer error)."""
    user = db.get(User, user_id)
    if not user:
        raise ValueError(f"notify: unknown user {user_id}")
    n = Notification(
        institution_id=user.institution_id,
        user_id=user.id,
        title=title[:200],
        message=message,
        type=ntype if ntype in TYPES else "INFO",
        link=link,
    )
    db.add(n)
    db.flush()
    return n


def notify_many(
    db: Session,
    user_ids: list[str],
    title: str,
    message: str = "",
    ntype: str = "INFO",
    link: str | None = None,
) -> int:
    """Fan-out to many users (e.g. new assignment -> all students)."""
    count = 0
    for uid in user_ids:
        notify(db, uid, title, message, ntype, link)
        count += 1
    return count
