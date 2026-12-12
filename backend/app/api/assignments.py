"""Assignment routes - every query scoped to the caller's institution_id.
Creation is instructor/admin only (students must not invent assignments)."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.models.models import Assignment, Rubric, User
from app.services.notification_service import notify_many

router = APIRouter()
staff = require_roles("instructor", "admin")


class AssignmentIn(BaseModel):
    name: str
    due_date: datetime | None = None
    rubric_id: str | None = None


def _owned(db: Session, assignment_id: str, institution_id: str) -> Assignment:
    a = db.get(Assignment, assignment_id)
    if not a:
        raise HTTPException(404, "Not found")
    if a.institution_id != institution_id:
        raise HTTPException(403, "Wrong institution")
    return a


def _assignment_out(a: Assignment) -> dict:
    return {
        "id": a.id,
        "name": a.name,
        "rubric_id": a.rubric_id,
        "due_date": a.due_date.isoformat() if a.due_date else None,
    }


@router.get("/assignments")
def list_assignments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Assignment).filter_by(institution_id=user.institution_id).all()
    return [_assignment_out(a) for a in rows]


@router.post("/assignments", status_code=201)
def create_assignment(body: AssignmentIn, user: User = Depends(staff), db: Session = Depends(get_db)):
    rubric_id = None
    if body.rubric_id:
        r = db.get(Rubric, body.rubric_id)
        if not r:
            raise HTTPException(404, "Rubric not found")
        if r.institution_id != user.institution_id:
            raise HTTPException(403, "Wrong institution")
        rubric_id = r.id
    a = Assignment(institution_id=user.institution_id, name=body.name,
                   due_date=body.due_date, rubric_id=rubric_id)
    db.add(a)
    db.commit()
    db.refresh(a)
    # Phase 12 trigger: every student in the institution hears about it.
    student_ids = [
        u.id for u in db.query(User).filter_by(
            institution_id=user.institution_id, role="student").all()
    ]
    notify_many(db, student_ids, f"New assignment: {a.name}",
                "An instructor posted a new assignment.", "ASSIGNMENT",
                link=f"assignment:{a.id}")
    db.commit()
    return _assignment_out(a)


@router.get("/assignments/{assignment_id}")
def get_assignment(assignment_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = _owned(db, assignment_id, user.institution_id)
    rubric = None
    if a.rubric_id:
        r = db.get(Rubric, a.rubric_id)
        if r:
            rubric = {"id": r.id, "name": r.name, "assignment_type": r.assignment_type,
                      "version": r.version}
    out = _assignment_out(a)
    out["rubric"] = rubric
    return out
