"""Evaluations API — Phase 5: Human Review & Publish.

Provides:
- GET /evaluations/flagged (staff review queue)
- GET /evaluations/{id}
- PATCH /evaluations/{id}/review
- POST /evaluations/{id}/publish
"""
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.models.models import (
    Assignment,
    Evaluation,
    EvaluationRun,
    FeedbackItem,
    HumanReview,
    Rubric,
    RubricCriterion,
    Submission,
    User,
)
from app.services.audit import write_audit
from app.services.notification_service import notify

router = APIRouter(prefix="/evaluations", tags=["evaluations"])
staff = require_roles("instructor", "admin")


class CriterionReviewInput(BaseModel):
    criteria_id: str
    action: str = Field(..., pattern="^(ACCEPT|EDIT|REJECT)$")
    edited_score: Optional[float] = None
    notes: Optional[str] = None


class BatchReviewInput(BaseModel):
    reviews: Optional[List[CriterionReviewInput]] = None
    # Single review convenience fields
    criteria_id: Optional[str] = None
    action: Optional[str] = Field(None, pattern="^(ACCEPT|EDIT|REJECT)$")
    edited_score: Optional[float] = None
    notes: Optional[str] = None
    publish: bool = False


def _calculate_published_score(
    criteria: list[RubricCriterion],
    reviews_by_cid: dict[str, HumanReview],
    final_feedback: list[dict],
) -> float:
    feedback_scores = {
        f["criteria_id"]: float(f.get("score", 0.0))
        for f in (final_feedback or [])
        if "criteria_id" in f
    }
    total_possible = sum(c.max_score for c in criteria)
    if total_possible <= 0:
        return 0.0

    total_got = 0.0
    for c in criteria:
        rev = reviews_by_cid.get(c.id)
        if rev:
            if rev.action == "EDIT" and rev.edited_score is not None:
                total_got += rev.edited_score
            elif rev.action == "ACCEPT":
                total_got += feedback_scores.get(c.id, 0.0)
            elif rev.action == "REJECT":
                total_got += rev.edited_score if rev.edited_score is not None else 0.0
        else:
            total_got += feedback_scores.get(c.id, 0.0)

    pct = round((total_got / total_possible) * 100.0, 1)
    return max(0.0, min(100.0, pct))


@router.get("/flagged")
def flagged_queue(
    status: str = "all",  # all | pending | done
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    """Staff review queue: inconsistent (flagged) evaluations with context.

    pending = status FLAGGED (needs review), done = PUBLISHED, all = both.
    """
    if status not in ("all", "pending", "done"):
        raise HTTPException(400, "status must be all, pending or done")
    q = (
        db.query(Evaluation, Submission, Assignment, User)
        .join(Submission, Submission.id == Evaluation.submission_id)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .join(User, User.id == Submission.user_id)
        .filter(
            Assignment.institution_id == user.institution_id,
            Evaluation.consistency_flag.is_(True),
        )
    )
    if status == "pending":
        q = q.filter(Evaluation.status == "FLAGGED")
    elif status == "done":
        q = q.filter(Evaluation.status == "PUBLISHED")
    else:
        q = q.filter(Evaluation.status.in_(("FLAGGED", "PUBLISHED")))
    rows = q.order_by(Evaluation.created_at.desc()).all()

    reviewed_ids = (
        {r.evaluation_id for r in db.query(HumanReview.evaluation_id).filter(
            HumanReview.evaluation_id.in_([e.id for e, _, _, _ in rows])
        ).all()} if rows else set()
    )
    return [
        {
            "id": e.id,
            "submission_id": s.id,
            "assignment_id": a.id,
            "assignment_name": a.name,
            "student_name": u.name,
            "status": e.status,
            "final_score": e.final_score,
            "reviewed": e.id in reviewed_ids,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e, s, a, u in rows
    ]


@router.get("/{evaluation_id}")
def get_evaluation(
    evaluation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    eval_row = db.get(Evaluation, evaluation_id)
    if not eval_row:
        raise HTTPException(status_code=404, detail="Evaluation not found")

    sub = db.get(Submission, eval_row.submission_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(status_code=403, detail="Wrong institution")

    # Role check: students can only see their own PUBLISHED or DONE evaluations
    if user.role == "student":
        if sub.user_id != user.id:
            raise HTTPException(status_code=403, detail="Forbidden")
        if eval_row.status not in ("PUBLISHED", "DONE"):
            raise HTTPException(status_code=403, detail="Evaluation is pending instructor review")

    rubric = db.get(Rubric, eval_row.rubric_id)
    criteria = db.query(RubricCriterion).filter_by(rubric_id=eval_row.rubric_id).all() if rubric else []
    criteria_map = {c.id: c for c in criteria}

    # Fetch runs
    runs_data = []
    runs = db.query(EvaluationRun).filter_by(evaluation_id=eval_row.id).order_by(EvaluationRun.run_number.asc()).all()
    for run in runs:
        items = db.query(FeedbackItem).filter_by(evaluation_run_id=run.id).all()
        runs_data.append({
            "id": run.id,
            "run_number": run.run_number,
            "temperature": run.temperature,
            "model": run.model,
            "items": [
                {
                    "criteria_id": it.criteria_id,
                    "criteria_name": criteria_map[it.criteria_id].name if it.criteria_id in criteria_map else "Unknown",
                    "score": it.score,
                    "justification": it.justification,
                    "rag_sources": it.rag_sources or [],
                }
                for it in items
            ],
        })

    # Fetch human reviews
    reviews = db.query(HumanReview).filter_by(evaluation_id=eval_row.id).all()
    reviews_by_cid = {r.criteria_id: r for r in reviews}
    reviews_data = [
        {
            "id": r.id,
            "criteria_id": r.criteria_id,
            "criteria_name": criteria_map[r.criteria_id].name if r.criteria_id in criteria_map else "Unknown",
            "action": r.action,
            "edited_score": r.edited_score,
            "notes": r.notes,
            "instructor_id": r.instructor_id,
            "reviewed_at": r.reviewed_at.isoformat(),
        }
        for r in reviews
    ]

    all_reviewed = len(criteria) > 0 and all(c.id in reviews_by_cid for c in criteria)
    student = db.get(User, sub.user_id)

    return {
        "id": eval_row.id,
        "submission_id": sub.id,
        "assignment_id": assignment.id,
        "assignment_name": assignment.name,
        "student_name": student.name if student else "Unknown",
        "student_email": student.email if student else "",
        "file_name": Path(sub.file_path).name,
        "status": eval_row.status,
        "final_score": eval_row.final_score,
        "consistency_flag": eval_row.consistency_flag,
        "final_feedback": eval_row.final_feedback or [],
        "created_at": eval_row.created_at.isoformat(),
        "rubric": {
            "id": rubric.id if rubric else None,
            "name": rubric.name if rubric else None,
            "version": rubric.version if rubric else 1,
            "criteria": [
                {
                    "id": c.id,
                    "name": c.name,
                    "weight": c.weight,
                    "max_score": c.max_score,
                    "description": c.description,
                }
                for c in criteria
            ],
        },
        "runs": runs_data,
        "reviews": reviews_data,
        "all_reviewed": all_reviewed,
    }


@router.patch("/{evaluation_id}/review")
def review_evaluation(
    evaluation_id: str,
    payload: BatchReviewInput,
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    eval_row = db.get(Evaluation, evaluation_id)
    if not eval_row:
        raise HTTPException(status_code=404, detail="Evaluation not found")

    sub = db.get(Submission, eval_row.submission_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(status_code=403, detail="Wrong institution")

    criteria = db.query(RubricCriterion).filter_by(rubric_id=eval_row.rubric_id).all()
    valid_cids = {c.id for c in criteria}

    # Gather review items
    items_to_apply: list[CriterionReviewInput] = []
    if payload.reviews:
        items_to_apply.extend(payload.reviews)
    if payload.criteria_id and payload.action:
        items_to_apply.append(
            CriterionReviewInput(
                criteria_id=payload.criteria_id,
                action=payload.action,
                edited_score=payload.edited_score,
                notes=payload.notes,
            )
        )

    for item in items_to_apply:
        if item.criteria_id not in valid_cids:
            raise HTTPException(status_code=400, detail=f"Invalid criteria_id: {item.criteria_id}")

        existing = (
            db.query(HumanReview)
            .filter_by(evaluation_id=eval_row.id, criteria_id=item.criteria_id)
            .first()
        )
        if existing:
            existing.action = item.action
            existing.edited_score = item.edited_score
            existing.notes = item.notes
            existing.instructor_id = user.id
            existing.reviewed_at = datetime.now(timezone.utc)
        else:
            new_rev = HumanReview(
                id=str(uuid4()),
                evaluation_id=eval_row.id,
                instructor_id=user.id,
                criteria_id=item.criteria_id,
                action=item.action,
                edited_score=item.edited_score,
                notes=item.notes,
                reviewed_at=datetime.now(timezone.utc),
            )
            db.add(new_rev)

    db.flush()

    # Check review completeness
    current_reviews = db.query(HumanReview).filter_by(evaluation_id=eval_row.id).all()
    rev_by_cid = {r.criteria_id: r for r in current_reviews}
    all_reviewed = len(criteria) > 0 and all(c.id in rev_by_cid for c in criteria)

    if payload.publish:
        if not all_reviewed:
            missing = [c.name for c in criteria if c.id not in rev_by_cid]
            raise HTTPException(
                status_code=400,
                detail=f"Cannot publish: unreviewed criteria remain ({', '.join(missing)})",
            )
        # Recalculate score and publish
        new_score = _calculate_published_score(criteria, rev_by_cid, eval_row.final_feedback)
        eval_row.final_score = new_score
        eval_row.status = "PUBLISHED"
        sub.status = "PUBLISHED"
        write_audit(db, user, "evaluation_publish", "evaluation", eval_row.id,
                    {"assignment_id": assignment.id, "score": new_score})

    db.commit()

    # Phase 12 trigger: publish path shares one helper below.
    if eval_row.status == "PUBLISHED":
        _notify_published(db, assignment, sub, eval_row)

    return {
        "evaluation_id": eval_row.id,
        "status": eval_row.status,
        "final_score": eval_row.final_score,
        "all_reviewed": all_reviewed,
        "reviews_count": len(current_reviews),
        "published": eval_row.status == "PUBLISHED",
    }


@router.post("/{evaluation_id}/publish")
def publish_evaluation(
    evaluation_id: str,
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    eval_row = db.get(Evaluation, evaluation_id)
    if not eval_row:
        raise HTTPException(status_code=404, detail="Evaluation not found")

    sub = db.get(Submission, eval_row.submission_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(status_code=403, detail="Wrong institution")

    criteria = db.query(RubricCriterion).filter_by(rubric_id=eval_row.rubric_id).all()
    current_reviews = db.query(HumanReview).filter_by(evaluation_id=eval_row.id).all()
    rev_by_cid = {r.criteria_id: r for r in current_reviews}

    missing = [c.name for c in criteria if c.id not in rev_by_cid]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot publish: unreviewed criteria remain ({', '.join(missing)})",
        )

    new_score = _calculate_published_score(criteria, rev_by_cid, eval_row.final_feedback)
    eval_row.final_score = new_score
    eval_row.status = "PUBLISHED"
    sub.status = "PUBLISHED"
    write_audit(db, user, "evaluation_publish", "evaluation", eval_row.id,
                {"assignment_id": assignment.id, "score": new_score})
    db.commit()

    _notify_published(db, assignment, sub, eval_row)

    return {
        "evaluation_id": eval_row.id,
        "status": eval_row.status,
        "final_score": eval_row.final_score,
        "published": True,
    }


def _notify_published(db: Session, assignment: Assignment, sub: Submission, eval_row: Evaluation) -> None:
    """Phase 12 trigger: the submitting student hears about published feedback."""
    notify(db, sub.user_id, f"Feedback published: {assignment.name}",
           f"Your submission scored {eval_row.final_score}%.",
           "EVAL_PUBLISHED", link=f"evaluation:{eval_row.id}")
    db.commit()
