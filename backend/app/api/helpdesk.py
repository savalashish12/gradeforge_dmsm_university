"""P7 helpdesk: category routing, SLA, internal notes, reopen/rate, stats."""
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.core.uploads import MAX_DOC_BYTES, UPLOAD_ROOT, check_size, sniff_doc_type
from app.models.models import (
    Course,
    Semester,
    StudentEnrollment,
    Ticket,
    TicketCategory,
    TicketComment,
    TicketEvent,
    User,
)
from app.services.notification_service import notify

router = APIRouter(prefix="/helpdesk", tags=["helpdesk"])

PRIORITIES = ("low", "normal", "high", "urgent")
STATUSES = ("open", "assigned", "in_progress", "waiting", "resolved", "closed", "reopened")
FINAL_STATUSES = ("resolved", "closed")
DEFAULT_SLA_HOURS = {"urgent": 4, "high": 8, "normal": 24, "low": 72}
STAFF_ROLES = ("admin", "hod", "instructor", "tp_officer")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _is_staff(user: User) -> bool:
    return user.role in STAFF_ROLES


def _requester_dept_ids(db: Session, user: User) -> set[str]:
    if user.department_id:
        return {user.department_id}
    depts = set()
    for e in db.query(StudentEnrollment).filter_by(user_id=user.id, institution_id=user.institution_id).all():
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if course and course.department_id:
            depts.add(course.department_id)
    return depts


def _pick_assignee(db: Session, institution_id: str, role: str, requester: User) -> User | None:
    cands = (
        db.query(User)
        .filter_by(role=role, institution_id=institution_id, is_active=True)
        .order_by(User.name).all()
    )
    if not cands:
        return None
    depts = _requester_dept_ids(db, requester)
    for c in cands:
        if c.department_id and c.department_id in depts:
            return c
    return cands[0]


def _sla_hours(category: TicketCategory, priority: str) -> float:
    hours = (category.sla_hours or {}).get(priority)
    return float(hours) if hours is not None else float(DEFAULT_SLA_HOURS[priority])


def _event(db: Session, ticket: Ticket, actor_id: str, action: str, from_value=None, to_value=None, remark=None) -> None:
    db.add(TicketEvent(
        institution_id=ticket.institution_id, ticket_id=ticket.id, actor_id=actor_id,
        action=action, from_value=str(from_value) if from_value is not None else None,
        to_value=str(to_value) if to_value is not None else None, remark=remark,
    ))


def _visible(db: Session, ticket: Ticket, user: User) -> bool:
    if user.role == "admin":
        return True
    if ticket.requester_id == user.id or ticket.assignee_id == user.id:
        return True
    if user.role == "hod" and user.department_id:
        req = db.get(User, ticket.requester_id)
        if req and user.department_id in _requester_dept_ids(db, req):
            return True
    if user.role == "tp_officer":
        cat = db.get(TicketCategory, ticket.category_id)
        if cat and cat.default_assignee_role == "tp_officer":
            return True
    return False


def _breached(ticket: Ticket) -> bool:
    due = _aware(ticket.sla_due_at)
    return bool(due and due < _now() and ticket.status not in FINAL_STATUSES)


def _ticket_out(db: Session, t: Ticket) -> dict:
    req = db.get(User, t.requester_id)
    assignee = db.get(User, t.assignee_id) if t.assignee_id else None
    cat = db.get(TicketCategory, t.category_id)
    return {
        "id": t.id, "requester_id": t.requester_id, "requester_name": req.name if req else None,
        "category_id": t.category_id, "category_name": cat.name if cat else None,
        "subject": t.subject, "description": t.description, "priority": t.priority, "status": t.status,
        "assignee_id": t.assignee_id, "assignee_name": assignee.name if assignee else None,
        "sla_due_at": t.sla_due_at.isoformat() if t.sla_due_at else None,
        "sla_breached": _breached(t),
        "first_response_at": t.first_response_at.isoformat() if t.first_response_at else None,
        "resolved_at": t.resolved_at.isoformat() if t.resolved_at else None,
        "rating": t.rating, "has_attachment": bool(t.attachment_path),
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "updated_at": t.updated_at.isoformat() if t.updated_at else None,
    }


def _get_ticket(db: Session, ticket_id: str, user: User) -> Ticket:
    t = db.get(Ticket, ticket_id)
    if not t or t.institution_id != user.institution_id:
        raise HTTPException(404, "Ticket not found")
    if not _visible(db, t, user):
        raise HTTPException(403, "Not authorized for this ticket")
    return t


# --- categories ---------------------------------------------------------------

class CategoryIn(BaseModel):
    name: str
    default_assignee_role: str = "admin"
    sla_hours: dict | None = None
    active: bool = True


@router.get("/categories")
def list_categories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(TicketCategory).filter_by(institution_id=user.institution_id)
    if user.role != "admin":
        q = q.filter_by(active=True)
    return [
        {"id": c.id, "name": c.name, "default_assignee_role": c.default_assignee_role,
         "sla_hours": c.sla_hours or {}, "active": c.active}
        for c in q.order_by(TicketCategory.name).all()
    ]


@router.post("/categories", status_code=201)
def create_category(body: CategoryIn, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    if body.default_assignee_role not in ("admin", "hod", "tp_officer"):
        raise HTTPException(400, "default_assignee_role must be admin, hod or tp_officer")
    c = TicketCategory(institution_id=user.institution_id, **body.model_dump())
    db.add(c); db.commit(); db.refresh(c)
    return {"id": c.id, "name": c.name, "default_assignee_role": c.default_assignee_role,
            "sla_hours": c.sla_hours or {}, "active": c.active}


@router.patch("/categories/{category_id}")
def update_category(category_id: str, body: CategoryIn, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    c = db.get(TicketCategory, category_id)
    if not c or c.institution_id != user.institution_id:
        raise HTTPException(404, "Category not found")
    if body.default_assignee_role not in ("admin", "hod", "tp_officer"):
        raise HTTPException(400, "default_assignee_role must be admin, hod or tp_officer")
    for k, v in body.model_dump().items():
        setattr(c, k, v)
    db.commit(); db.refresh(c)
    return {"id": c.id, "name": c.name, "default_assignee_role": c.default_assignee_role,
            "sla_hours": c.sla_hours or {}, "active": c.active}


@router.get("/staff-users")
def staff_users(user: User = Depends(require_roles(*STAFF_ROLES)), db: Session = Depends(get_db)):
    rows = (
        db.query(User)
        .filter(User.institution_id == user.institution_id, User.role.in_(STAFF_ROLES), User.is_active.is_(True))
        .order_by(User.name).all()
    )
    return [{"id": u.id, "name": u.name, "role": u.role} for u in rows]


# --- tickets ------------------------------------------------------------------

class TicketIn(BaseModel):
    category_id: str
    subject: str
    description: str
    priority: str = "normal"


@router.post("/tickets", status_code=201)
def create_ticket(body: TicketIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cat = db.get(TicketCategory, body.category_id)
    if not cat or cat.institution_id != user.institution_id or not cat.active:
        raise HTTPException(404, "Category not found")
    if body.priority not in PRIORITIES:
        raise HTTPException(400, "Invalid priority")
    if not (body.subject or "").strip() or not (body.description or "").strip():
        raise HTTPException(400, "Subject and description are required")
    assignee = _pick_assignee(db, user.institution_id, cat.default_assignee_role, user)
    ticket = Ticket(
        institution_id=user.institution_id, requester_id=user.id, category_id=cat.id,
        subject=body.subject.strip(), description=body.description.strip(), priority=body.priority,
        status="assigned" if assignee else "open",
        assignee_id=assignee.id if assignee else None,
        sla_due_at=_now() + timedelta(hours=_sla_hours(cat, body.priority)),
    )
    db.add(ticket); db.flush()
    _event(db, ticket, user.id, "created")
    if assignee:
        _event(db, ticket, user.id, "assigned", None, assignee.id)
    db.commit(); db.refresh(ticket)
    if assignee:
        notify(db, assignee.id, f"New helpdesk ticket: {ticket.subject}", "A ticket is assigned to you.", "INFO", link="helpdesk")
    notify(db, user.id, f"Ticket created: {ticket.subject}", "We have received your ticket.", "INFO", link="helpdesk")
    db.commit()
    return _ticket_out(db, ticket)


@router.get("/tickets")
def list_tickets(
    status: str | None = None,
    category_id: str | None = None,
    priority: str | None = None,
    assignee_id: str | None = None,
    breach: bool | None = None,
    mine: bool | None = None,
    limit: int = 100,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Ticket).filter_by(institution_id=user.institution_id)
    if status:
        q = q.filter_by(status=status)
    if category_id:
        q = q.filter_by(category_id=category_id)
    if priority:
        q = q.filter_by(priority=priority)
    if assignee_id:
        q = q.filter_by(assignee_id=assignee_id)
    if mine:
        q = q.filter_by(requester_id=user.id)
    rows = q.order_by(Ticket.created_at.desc()).all()
    rows = [t for t in rows if _visible(db, t, user)]
    if breach:
        rows = [t for t in rows if _breached(t)]
    limit = max(1, min(limit, 500))
    offset = max(0, offset)
    return [_ticket_out(db, t) for t in rows[offset:offset + limit]]


@router.get("/tickets/{ticket_id}")
def get_ticket(ticket_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = _get_ticket(db, ticket_id, user)
    comments_q = db.query(TicketComment).filter_by(ticket_id=t.id).order_by(TicketComment.created_at)
    if not _is_staff(user):
        comments_q = comments_q.filter_by(is_internal=False)
    comments = comments_q.all()
    events = db.query(TicketEvent).filter_by(ticket_id=t.id).order_by(TicketEvent.created_at).all()
    out = _ticket_out(db, t)
    out["comments"] = [
        {
            "id": c.id, "author_id": c.author_id,
            "author_name": (db.get(User, c.author_id).name if db.get(User, c.author_id) else None),
            "body": c.body, "is_internal": c.is_internal,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in comments
    ]
    out["events"] = [
        {
            "id": e.id, "action": e.action, "from_value": e.from_value, "to_value": e.to_value,
            "actor_id": e.actor_id,
            "actor_name": (db.get(User, e.actor_id).name if db.get(User, e.actor_id) else None),
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in events
    ]
    return out


class CommentIn(BaseModel):
    body: str
    is_internal: bool = False


@router.post("/tickets/{ticket_id}/comments", status_code=201)
def add_comment(ticket_id: str, body: CommentIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = _get_ticket(db, ticket_id, user)
    if not (body.body or "").strip():
        raise HTTPException(400, "Comment body is required")
    is_internal = bool(body.is_internal and _is_staff(user))
    comment = TicketComment(
        institution_id=t.institution_id, ticket_id=t.id, author_id=user.id,
        body=body.body.strip(), is_internal=is_internal,
    )
    db.add(comment)
    if _is_staff(user) and user.id != t.requester_id and not t.first_response_at:
        t.first_response_at = _now()
    _event(db, t, user.id, "commented")
    db.commit(); db.refresh(comment)
    if user.id == t.requester_id:
        if t.assignee_id:
            notify(db, t.assignee_id, f"Comment on ticket: {t.subject}", "The requester replied.", "INFO", link="helpdesk")
    elif is_internal:
        if t.assignee_id and t.assignee_id != user.id:
            notify(db, t.assignee_id, f"Internal note on ticket: {t.subject}", "A staff member added an internal note.", "INFO", link="helpdesk")
    else:
        notify(db, t.requester_id, f"Reply on ticket: {t.subject}", "Support replied to your ticket.", "INFO", link="helpdesk")
    db.commit()
    return {
        "id": comment.id, "author_id": comment.author_id, "body": comment.body,
        "is_internal": comment.is_internal,
        "created_at": comment.created_at.isoformat() if comment.created_at else None,
    }


class TicketPatchIn(BaseModel):
    status: str | None = None
    assignee_id: str | None = None


@router.patch("/tickets/{ticket_id}")
def update_ticket(ticket_id: str, body: TicketPatchIn, user: User = Depends(require_roles(*STAFF_ROLES)), db: Session = Depends(get_db)):
    t = _get_ticket(db, ticket_id, user)
    can_manage = user.role in ("admin", "hod", "tp_officer") or t.assignee_id == user.id
    if not can_manage:
        raise HTTPException(403, "Only the assignee or helpdesk staff can update this ticket")
    if body.status is not None and body.status not in STATUSES:
        raise HTTPException(400, "Invalid status")
    new_assignee = None
    if body.assignee_id is not None:
        new_assignee = db.get(User, body.assignee_id)
        if not new_assignee or new_assignee.institution_id != user.institution_id or new_assignee.role == "student":
            raise HTTPException(400, "Assignee must be a staff user in this institution")
    old_status, old_assignee = t.status, t.assignee_id
    if body.assignee_id is not None:
        t.assignee_id = body.assignee_id
        if t.status == "open":
            t.status = "assigned"
        _event(db, t, user.id, "assigned", old_assignee, body.assignee_id)
    if body.status is not None and body.status != t.status:
        t.status = body.status
        if body.status == "resolved":
            t.resolved_at = _now()
        if body.status == "reopened":
            t.resolved_at = None
        _event(db, t, user.id, "status_changed", old_status, body.status)
    db.commit(); db.refresh(t)
    if body.status is not None and body.status != old_status:
        notify(db, t.requester_id, f"Ticket status: {t.subject}", f"Status is now {t.status}.", "INFO", link="helpdesk")
    if new_assignee:
        notify(db, new_assignee.id, f"Ticket assigned to you: {t.subject}", "A ticket was assigned to you.", "INFO", link="helpdesk")
    db.commit()
    return _ticket_out(db, t)


@router.post("/tickets/{ticket_id}/reopen")
def reopen_ticket(ticket_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = _get_ticket(db, ticket_id, user)
    if t.requester_id != user.id:
        raise HTTPException(403, "Only the requester can reopen this ticket")
    if t.status not in FINAL_STATUSES:
        raise HTTPException(409, "Ticket is not resolved or closed")
    resolved = _aware(t.resolved_at)
    if resolved and _now() - resolved > timedelta(days=7):
        raise HTTPException(409, "Reopen window (7 days after resolution) has passed")
    old = t.status
    t.status = "reopened"
    t.resolved_at = None
    _event(db, t, user.id, "status_changed", old, "reopened")
    db.commit(); db.refresh(t)
    if t.assignee_id:
        notify(db, t.assignee_id, f"Ticket reopened: {t.subject}", "The requester reopened this ticket.", "INFO", link="helpdesk")
        db.commit()
    return _ticket_out(db, t)


class RateIn(BaseModel):
    rating: int


@router.post("/tickets/{ticket_id}/rate")
def rate_ticket(ticket_id: str, body: RateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = _get_ticket(db, ticket_id, user)
    if t.requester_id != user.id:
        raise HTTPException(403, "Only the requester can rate this ticket")
    if t.status not in FINAL_STATUSES:
        raise HTTPException(409, "Ticket can only be rated after resolution")
    if not (1 <= body.rating <= 5):
        raise HTTPException(400, "Rating must be 1-5")
    t.rating = body.rating
    _event(db, t, user.id, "rated", None, body.rating)
    db.commit(); db.refresh(t)
    return _ticket_out(db, t)


@router.post("/tickets/{ticket_id}/attachment", status_code=201)
async def upload_attachment(ticket_id: str, file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    t = _get_ticket(db, ticket_id, user)
    data = await file.read()
    check_size(data, MAX_DOC_BYTES, "Attachment must be 5 MB or smaller")
    ext = sniff_doc_type(data)
    if not ext:
        raise HTTPException(400, "Only PDF, JPG or PNG attachments are allowed")

    dest_dir = UPLOAD_ROOT / "helpdesk" / t.id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{uuid.uuid4().hex}.{ext}"
    dest.write_bytes(data)
    t.attachment_path = str(dest)
    _event(db, t, user.id, "attachment_added")
    db.commit()
    if user.id == t.requester_id and t.assignee_id:
        notify(db, t.assignee_id, f"Attachment on ticket: {t.subject}", "The requester added an attachment.", "INFO", link="helpdesk")
        db.commit()
    return {"ok": True, "has_attachment": True}


@router.get("/stats")
def helpdesk_stats(user: User = Depends(require_roles(*STAFF_ROLES)), db: Session = Depends(get_db)):
    rows = db.query(Ticket).filter_by(institution_id=user.institution_id).all()
    rows = [t for t in rows if _visible(db, t, user)]
    open_by_category: dict[str, int] = {}
    by_status: dict[str, int] = {}
    for t in rows:
        by_status[t.status] = by_status.get(t.status, 0) + 1
        if t.status not in FINAL_STATUSES:
            cat = db.get(TicketCategory, t.category_id)
            name = cat.name if cat else "Unknown"
            open_by_category[name] = open_by_category.get(name, 0) + 1
    breaches = sum(1 for t in rows if _breached(t))
    first_hours = [
        (_aware(t.first_response_at) - _aware(t.created_at)).total_seconds() / 3600
        for t in rows if t.first_response_at and t.created_at
    ]
    resolve_hours = [
        (_aware(t.resolved_at) - _aware(t.created_at)).total_seconds() / 3600
        for t in rows if t.resolved_at and t.created_at
    ]
    return {
        "total": len(rows),
        "open_total": sum(v for k, v in by_status.items() if k not in FINAL_STATUSES),
        "open_by_category": open_by_category,
        "by_status": by_status,
        "sla_breaches": breaches,
        "avg_first_response_hours": round(sum(first_hours) / len(first_hours), 2) if first_hours else 0.0,
        "avg_resolution_hours": round(sum(resolve_hours) / len(resolve_hours), 2) if resolve_hours else 0.0,
    }
