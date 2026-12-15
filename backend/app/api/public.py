"""UI-1 public endpoints: footer newsletter signup (store email, unique,
rate-limited, 200 for duplicates) + one-click unsubscribe by token."""
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.core.auth import require_roles
from app.core.database import get_db
from app.core.ratelimit import rate_limited
from app.models.models import ContactMessage, NewsletterSubscriber, User

router = APIRouter(tags=["public"])


class NewsletterIn(BaseModel):
    email: EmailStr


def _unsubscribe_path(token: str) -> str:
    return f"/public/newsletter/unsubscribe?token={token}"


@router.post("/public/newsletter", summary="Subscribe to the newsletter")
def subscribe(body: NewsletterIn, request: Request, db: Session = Depends(get_db)):
    """Store the email (unique). Duplicates and resubscribes still return 200."""
    email = str(body.email).strip().lower()
    rate_limited(request, "newsletter", 5, identity=email)
    row = db.query(NewsletterSubscriber).filter_by(email=email).first()
    if row:
        if not row.is_subscribed:
            row.is_subscribed = True
            db.commit()
        return {"ok": True, "already_subscribed": True, "unsubscribe_path": _unsubscribe_path(row.unsubscribe_token)}
    row = NewsletterSubscriber(
        email=email,
        unsubscribe_token=secrets.token_urlsafe(24),
        is_subscribed=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"ok": True, "already_subscribed": False, "unsubscribe_path": _unsubscribe_path(row.unsubscribe_token)}


class ContactIn(BaseModel):
    name: str
    email: EmailStr
    role: str = "Other"
    subject: str
    message: str
    website: str | None = None  # honeypot: real users never fill this


def _contact_out(m: ContactMessage) -> dict:
    return {
        "id": m.id, "name": m.name, "email": m.email, "role": m.role,
        "subject": m.subject, "message": m.message, "status": m.status,
        "created_at": m.created_at.isoformat() if m.created_at else None,
    }


@router.post("/public/contact", summary="Send a contact message")
def contact_submit(body: ContactIn, request: Request, db: Session = Depends(get_db)):
    """Store a contact message (rate-limited). Honeypot hits are silently dropped."""
    email = str(body.email).strip().lower()
    rate_limited(request, "contact", 5, identity=email)
    if body.website:
        return {"ok": True, "stored": False}
    if not body.name.strip() or not body.subject.strip() or not body.message.strip():
        raise HTTPException(400, "Name, subject and message are required")
    row = ContactMessage(
        name=body.name.strip()[:200],
        email=email,
        role=(body.role.strip()[:30] or "Other"),
        subject=body.subject.strip()[:300],
        message=body.message.strip()[:5000],
        status="new",
    )
    db.add(row)
    db.commit()
    return {"ok": True, "stored": True}


@router.get("/admin/contact-messages", summary="List contact messages (admin)")
def contact_list(
    limit: int = 100,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    limit = max(1, min(limit, 500))
    rows = db.query(ContactMessage).order_by(ContactMessage.created_at.desc()).limit(limit).all()
    return [_contact_out(r) for r in rows]


@router.patch("/admin/contact-messages/{message_id}/handled", summary="Mark a contact message handled (admin)")
def contact_handled(
    message_id: str,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    row = db.get(ContactMessage, message_id)
    if not row:
        raise HTTPException(404, "Message not found")
    row.status = "handled"
    db.commit()
    db.refresh(row)
    return _contact_out(row)


@router.get("/public/newsletter/unsubscribe", summary="Unsubscribe (one-click token link)")
def unsubscribe(token: str, db: Session = Depends(get_db)):
    row = db.query(NewsletterSubscriber).filter_by(unsubscribe_token=token).first()
    if not row:
        raise HTTPException(404, "Invalid unsubscribe token")
    if row.is_subscribed:
        row.is_subscribed = False
        db.commit()
    return {"ok": True, "unsubscribed": True}
