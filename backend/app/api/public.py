"""UI-1 public endpoints: footer newsletter signup (store email, unique,
rate-limited, 200 for duplicates) + one-click unsubscribe by token."""
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.ratelimit import rate_limited
from app.models.models import NewsletterSubscriber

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


@router.get("/public/newsletter/unsubscribe", summary="Unsubscribe (one-click token link)")
def unsubscribe(token: str, db: Session = Depends(get_db)):
    row = db.query(NewsletterSubscriber).filter_by(unsubscribe_token=token).first()
    if not row:
        raise HTTPException(404, "Invalid unsubscribe token")
    if row.is_subscribed:
        row.is_subscribed = False
        db.commit()
    return {"ok": True, "unsubscribed": True}
