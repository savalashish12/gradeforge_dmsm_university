"""Rubric CRUD — instructor/admin only for writes. Students see rubrics of
their own institution (they need criteria to understand grading)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.models.models import Rubric, RubricCriterion, User
from app.services import embedder
from app.services.rubric_engine import ASSIGNMENT_TYPES, validate_criteria

router = APIRouter()

staff = require_roles("instructor", "admin")


class CriterionIn(BaseModel):
    name: str
    weight: float
    max_score: float
    description: str


class RubricIn(BaseModel):
    name: str
    assignment_type: str = "essay"
    criteria: list[CriterionIn]


def _shape(rubric: Rubric, db: Session) -> dict:
    crits = db.query(RubricCriterion).filter_by(rubric_id=rubric.id).all()
    return {
        "id": rubric.id,
        "name": rubric.name,
        "assignment_type": rubric.assignment_type,
        "version": rubric.version,
        "criteria": [
            {"id": c.id, "name": c.name, "weight": c.weight,
             "max_score": c.max_score, "description": c.description,
             "embedded": c.description_embedding is not None}
            for c in crits
        ],
    }


def _owned_rubric(db: Session, rubric_id: str, institution_id: str) -> Rubric:
    r = db.get(Rubric, rubric_id)
    if not r:
        raise HTTPException(404, "Rubric not found")
    if r.institution_id != institution_id:
        raise HTTPException(403, "Wrong institution")
    return r


@router.post("/rubrics", status_code=201)
def create_rubric(body: RubricIn, user: User = Depends(staff), db: Session = Depends(get_db)):
    if body.assignment_type not in ASSIGNMENT_TYPES:
        raise HTTPException(400, f"assignment_type must be one of {ASSIGNMENT_TYPES}")
    try:
        validate_criteria([c.model_dump() for c in body.criteria])
    except ValueError as e:
        raise HTTPException(400, str(e))

    rubric = Rubric(institution_id=user.institution_id, name=body.name,
                    assignment_type=body.assignment_type)
    db.add(rubric)
    db.flush()  # need rubric.id for criteria rows

    # Embed descriptions now so Phase 4 RAG can retrieve immediately.
    # First real call downloads the model once into F:\GradeForge\.cache.
    vectors = embedder.embed_texts([c.description for c in body.criteria])
    for c, vec in zip(body.criteria, vectors):
        db.add(RubricCriterion(rubric_id=rubric.id, name=c.name, weight=c.weight,
                               max_score=c.max_score, description=c.description,
                               description_embedding=vec))
    db.commit()
    db.refresh(rubric)
    return _shape(rubric, db)


@router.get("/rubrics")
def list_rubrics(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Rubric).filter_by(institution_id=user.institution_id).all()
    return [{"id": r.id, "name": r.name, "assignment_type": r.assignment_type,
             "version": r.version} for r in rows]


@router.get("/rubrics/{rubric_id}")
def get_rubric(rubric_id: str, user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    return _shape(_owned_rubric(db, rubric_id, user.institution_id), db)
