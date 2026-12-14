"""Pipeline runner (Phase 4): invoke the graph, persist everything, flip status.

Called by POST /submissions/{id}/evaluate (staff retry) and by the upload
auto-evaluation background task. Re-evaluation reuses the submission's
existing Evaluation row (unique per submission) instead of duplicating it.
"""
from sqlalchemy.orm import Session

from app.agents.evaluator_graph import build_evaluator_graph
from app.models.models import (
    Assignment,
    ChunkEmbedding,
    DocChunk,
    Evaluation,
    EvaluationRun,
    FeedbackItem,
    HumanReview,
    Rubric,
    RubricCriterion,
    Submission,
    User,
)
from app.services import embedder
from app.services.notification_service import notify_many

_GRAPH = build_evaluator_graph()


def _criterion_dicts(rubric_id: str, db: Session) -> list[dict]:
    crits = db.query(RubricCriterion).filter_by(rubric_id=rubric_id).all()
    missing = [c for c in crits if not c.description_embedding]
    if missing:
        vectors = embedder.embed_texts([c.description for c in missing])
        for c, vec in zip(missing, vectors):
            c.description_embedding = vec
        db.flush()
    return [{"criteria_id": c.id, "name": c.name, "max_score": c.max_score,
             "weight": c.weight, "description": c.description,
             "embedding": c.description_embedding} for c in crits]


def _percent(feedback: list[dict], lookup: dict[str, float]) -> float:
    total = sum(lookup[f["criteria_id"]] for f in feedback)
    got = sum(float(f["score"]) for f in feedback)
    return round(got / total * 100, 1) if total else 0.0


def run_evaluation(submission_id: str, db: Session) -> dict:
    sub = db.get(Submission, submission_id)
    if not sub:
        raise ValueError("Submission not found")
    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or not assignment.rubric_id:
        raise ValueError("Assignment has no rubric attached")
    rubric = db.get(Rubric, assignment.rubric_id)

    criteria = _criterion_dicts(rubric.id, db)
    max_by_id = {c["criteria_id"]: float(c["max_score"]) for c in criteria}
    state = _GRAPH.invoke({
        "file_path": sub.file_path,
        "rubric": {"criteria": criteria},
    })

    flagged = bool(state.get("consistency_flag"))
    final = state.get("final_feedback")

    new_status = "FLAGGED" if flagged else "DONE"
    new_score = _percent(final, max_by_id) if final else None
    evaluation = db.query(Evaluation).filter_by(submission_id=sub.id).first()
    if evaluation:
        run_ids = [r.id for r in db.query(EvaluationRun).filter_by(evaluation_id=evaluation.id).all()]
        if run_ids:
            db.query(FeedbackItem).filter(FeedbackItem.evaluation_run_id.in_(run_ids)).delete(synchronize_session=False)
        db.query(EvaluationRun).filter_by(evaluation_id=evaluation.id).delete(synchronize_session=False)
        db.query(HumanReview).filter_by(evaluation_id=evaluation.id).delete(synchronize_session=False)
        evaluation.rubric_id = rubric.id
        evaluation.rubric_version = rubric.version
        evaluation.status = new_status
        evaluation.final_score = new_score
        evaluation.consistency_flag = flagged
        evaluation.final_feedback = final
        db.flush()
    else:
        evaluation = Evaluation(
            submission_id=sub.id, rubric_id=rubric.id, rubric_version=rubric.version,
            status=new_status, final_score=new_score,
            consistency_flag=flagged, final_feedback=final,
        )
        db.add(evaluation)
        db.flush()

    # persist chunks (clear any from a previous run first)
    old_chunk_ids = [c.id for c in db.query(DocChunk).filter_by(submission_id=sub.id).all()]
    if old_chunk_ids:
        db.query(ChunkEmbedding).filter(ChunkEmbedding.chunk_id.in_(old_chunk_ids)).delete(synchronize_session=False)
        db.query(DocChunk).filter(DocChunk.id.in_(old_chunk_ids)).delete(synchronize_session=False)
        db.flush()
    for i, (text, emb) in enumerate(zip(state["chunks"], state["chunk_embeddings"])):
        chunk = DocChunk(submission_id=sub.id, chunk_index=i, chunk_text=text,
                         token_count=len(text.split()))
        db.add(chunk)
        db.flush()
        db.add(ChunkEmbedding(chunk_id=chunk.id, embedding=emb))

    sources_by_criterion: dict[str, list] = {}
    for e in state.get("rag_context", []):
        sources_by_criterion.setdefault(e["criteria_id"], []).append(e["chunk_index"])
    for run_number, key, temp in ((1, "run_1", 0.0), (2, "run_2", 0.3)):
        run = EvaluationRun(evaluation_id=evaluation.id, run_number=run_number,
                            temperature=temp, model="llama-3.3-70b-versatile")
        db.add(run)
        db.flush()
        for s in state[key]:
            db.add(FeedbackItem(evaluation_run_id=run.id, criteria_id=s["criteria_id"],
                                score=float(s["score"]), justification=s.get("justification", ""),
                                rag_sources=sources_by_criterion.get(s["criteria_id"], [])))

    sub.status = "FLAGGED" if flagged else "DONE"
    db.commit()

    # Phase 12 trigger: flagged runs page every instructor + admin.
    if flagged:
        staff_ids = [
            u.id for u in db.query(User).filter(
                User.institution_id == assignment.institution_id,
                User.role.in_(["instructor", "admin"]),
            ).all()
        ]
        student = db.get(User, sub.user_id)
        notify_many(db, staff_ids,
                    f"Evaluation flagged: {assignment.name}",
                    f"{student.name if student else 'A submission'} needs human review "
                    f"(consistency delta > 8).",
                    "EVAL_FLAGGED", link=f"evaluation:{evaluation.id}")
        db.commit()

    return {"evaluation_id": evaluation.id, "status": evaluation.status,
            "final_score": evaluation.final_score, "consistency_flag": flagged,
            "deltas": state.get("consistency_deltas", [])}
