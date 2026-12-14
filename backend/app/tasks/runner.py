"""In-process background runner and real-time SSE pub/sub (Phase 6).

Provides an in-memory event bus and background worker pipeline that runs
locally without requiring Redis or external workers, while remaining
compatible with Celery tasks.
"""
import asyncio
import json
import logging
from collections import defaultdict
from typing import AsyncGenerator, Dict, Set

from app.core.database import SessionLocal
from app.models.models import Evaluation, Submission
from app.services import pipeline

logger = logging.getLogger("gradeforge.tasks")

# submission_id -> set of asyncio.Queue
_listeners: Dict[str, Set[asyncio.Queue]] = defaultdict(set)


async def subscribe_submission(
    submission_id: str,
    current_status: str = "QUEUED",
    once: bool = False,
) -> AsyncGenerator[str, None]:
    """Yields SSE formatted strings until terminal event or timeout is reached."""
    # Emit initial state immediately
    initial = {"submission_id": submission_id, "status": current_status, "step": "initial"}
    yield f"data: {json.dumps(initial)}\n\n"

    # If already terminal or one-shot requested, end stream
    if once or current_status in ("DONE", "FLAGGED", "PUBLISHED", "FAILED", "ERROR"):
        yield f"data: {json.dumps({'submission_id': submission_id, 'status': current_status, 'terminal': True})}\n\n"
        return

    q: asyncio.Queue = asyncio.Queue()
    _listeners[submission_id].add(q)
    try:
        while True:
            try:
                evt = await asyncio.wait_for(q.get(), timeout=2.0)
                yield f"data: {json.dumps(evt)}\n\n"
                if evt.get("terminal"):
                    break
            except asyncio.TimeoutError:
                # Close stream after inactivity to free resources
                break
    finally:
        _listeners[submission_id].discard(q)
        if not _listeners[submission_id]:
            _listeners.pop(submission_id, None)




def publish_event(submission_id: str, event_data: dict) -> None:
    """Broadcast an event to all connected SSE clients for this submission."""
    queues = list(_listeners.get(submission_id, []))
    for q in queues:
        try:
            q.put_nowait(event_data)
        except Exception as e:
            logger.debug(f"Failed to push to queue: {e}")


def eval_task(submission_id: str) -> dict:
    """Synchronous / background worker task for evaluating a submission."""
    db = SessionLocal()
    try:
        sub = db.get(Submission, submission_id)
        if not sub:
            return {"error": "Submission not found"}

        sub.status = "PROCESSING"
        db.commit()
        publish_event(submission_id, {"submission_id": submission_id, "status": "PROCESSING", "step": "parsing"})

        # Run pipeline
        publish_event(submission_id, {"submission_id": submission_id, "status": "PROCESSING", "step": "ai_evaluation"})
        result = pipeline.run_evaluation(submission_id, db)

        publish_event(submission_id, {"submission_id": submission_id, "status": "PROCESSING", "step": "consistency_check"})

        # Terminal event
        final_evt = {
            "submission_id": submission_id,
            "evaluation_id": result.get("evaluation_id"),
            "status": result.get("status"),
            "final_score": result.get("final_score"),
            "consistency_flag": result.get("consistency_flag"),
            "deltas": result.get("deltas", []),
            "terminal": True,
        }
        publish_event(submission_id, final_evt)
        return result
    except Exception as exc:
        # P9: never leave a submission stuck in PROCESSING — land on FAILED
        # with the reason stored so staff can retry.
        logger.exception(f"Evaluation failed for {submission_id}: {exc}")
        reason = str(exc)[:500] or exc.__class__.__name__
        try:
            sub = db.get(Submission, submission_id)
            if sub:
                sub.status = "FAILED"
                sub.failure_reason = reason
                db.commit()
        except Exception:
            db.rollback()
        publish_event(submission_id, {"submission_id": submission_id, "status": "FAILED", "error": reason, "terminal": True})
        return {"error": reason}
    finally:
        db.close()


def batch_eval_task(assignment_id: str) -> list[str]:
    """Find all QUEUED submissions for an assignment and evaluate them."""
    db = SessionLocal()
    try:
        queued = (
            db.query(Submission)
            .filter_by(assignment_id=assignment_id, status="QUEUED")
            .all()
        )
        sub_ids = [s.id for s in queued]
    finally:
        db.close()

    for sid in sub_ids:
        eval_task(sid)

    return sub_ids
