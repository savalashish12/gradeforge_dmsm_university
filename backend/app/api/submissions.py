"""Student submissions — upload + own list + file streaming + SSE.
Files live in F:\\GradeForge\\uploads.
"""
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.core.uploads import UPLOAD_ROOT, random_stored_name, validate_submission_upload
from app.models.models import Assignment, Evaluation, Submission, User
from app.services import pipeline
from app.tasks.runner import batch_eval_task, eval_task, publish_event, subscribe_submission

router = APIRouter()

staff = require_roles("instructor", "admin")

# UPLOAD_ROOT, ALLOWED_EXT semantics live in app.core.uploads (shared helper).
ALLOWED_EXT = {".pdf", ".docx"}
MAX_BYTES = 10 * 1024 * 1024  # 10 MB (P9 cap)


@router.post("/submissions/upload", status_code=201)
async def upload_submission(
    background_tasks: BackgroundTasks,
    assignment_id: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assignment = db.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(404, "Assignment not found")
    if assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")

    original = Path(file.filename or "").name  # strip any client-sent directories
    data = await file.read()
    # P9 shared helper: extension allow-list + content signature + 10 MB cap.
    suffix = validate_submission_upload(original, data)

    submission_id = str(uuid4())
    # Random stored name (original name kept only as display metadata).
    dest = UPLOAD_ROOT / submission_id / random_stored_name(suffix)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)

    sub = Submission(
        id=submission_id,
        assignment_id=assignment_id,
        user_id=user.id,
        file_path=str(dest),
        original_filename=original,
        status="QUEUED",
    )
    db.add(sub)
    db.commit()

    # C: auto-queue AI evaluation on upload (manual evaluate remains as retry).
    background_tasks.add_task(eval_task, sub.id)

    return {"id": sub.id, "status": "QUEUED", "file": original}


@router.get("/submissions/mine")
def my_submissions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Submission, Assignment.name)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .filter(Submission.user_id == user.id)
        .order_by(Submission.submitted_at.desc())
        .all()
    )
    evals = (
        {
            e.submission_id: e
            for e in db.query(Evaluation)
            .filter(Evaluation.submission_id.in_([s.id for s, _ in rows]))
            .all()
        }
        if rows
        else {}
    )
    out = []
    for s, aname in rows:
        e = evals.get(s.id)
        out.append({
            "id": s.id,
            "assignment_id": s.assignment_id,
            "assignment_name": aname,
            "file": s.original_filename or Path(s.file_path).name,
            "status": s.status,
            "failure_reason": s.failure_reason,
            "submitted_at": s.submitted_at.isoformat() if s.submitted_at else None,
            "evaluation_id": e.id if e else None,
            "evaluation": (
                {"score": e.final_score, "flagged": e.consistency_flag}
                if e
                else None
            ),

        })
    return out


@router.get("/assignments/{assignment_id}/submissions")
def assignment_submissions(
    assignment_id: str,
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    """Staff only: list all submissions for a given assignment."""
    assignment = db.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(404, "Assignment not found")
    if assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")

    subs = (
        db.query(Submission, User.name, User.email)
        .join(User, User.id == Submission.user_id)
        .filter(Submission.assignment_id == assignment_id)
        .order_by(Submission.submitted_at.desc())
        .all()
    )

    evals = {
        e.submission_id: e
        for e in db.query(Evaluation)
        .filter(Evaluation.submission_id.in_([s.id for s, _, _ in subs]))
        .all()
    } if subs else {}

    results = []
    for s, uname, uemail in subs:
        e = evals.get(s.id)
        results.append({
            "id": s.id,
            "assignment_id": s.assignment_id,
            "student_id": s.user_id,
            "student_name": uname,
            "student_email": uemail,
            "file": s.original_filename or Path(s.file_path).name,
            "status": s.status,
            "failure_reason": s.failure_reason,
            "submitted_at": s.submitted_at.isoformat() if s.submitted_at else None,
            "evaluation_id": e.id if e else None,
            "final_score": e.final_score if e else None,
            "consistency_flag": e.consistency_flag if e else False,
            "eval_status": e.status if e else None,
        })
    return results


@router.get("/submissions/{submission_id}/file")
def get_submission_file(
    submission_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Download/view the submission document."""
    sub = db.get(Submission, submission_id)
    if not sub:
        raise HTTPException(404, "Submission not found")

    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")

    if user.role == "student" and sub.user_id != user.id:
        raise HTTPException(403, "Forbidden")

    fpath = Path(sub.file_path)
    if not fpath.exists():
        raise HTTPException(404, "File not found on server")

    media_type = "application/pdf" if fpath.suffix.lower() == ".pdf" else "application/octet-stream"
    return FileResponse(path=str(fpath), filename=fpath.name, media_type=media_type)


@router.get("/submissions/{submission_id}/stream")
async def stream_submission_status(
    submission_id: str,
    once: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """SSE endpoint streaming live status updates."""
    sub = db.get(Submission, submission_id)
    if not sub:
        raise HTTPException(404, "Submission not found")

    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")

    if user.role == "student" and sub.user_id != user.id:
        raise HTTPException(403, "Forbidden")

    return StreamingResponse(
        subscribe_submission(submission_id, sub.status, once=once),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/submissions/{submission_id}/evaluate")
def evaluate_submission(
    submission_id: str,
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    """Trigger evaluation of a single submission."""
    sub = db.get(Submission, submission_id)
    if not sub:
        raise HTTPException(404, "Submission not found")
    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")

    try:
        publish_event(submission_id, {"submission_id": submission_id, "status": "PROCESSING", "step": "starting"})
        res = pipeline.run_evaluation(submission_id, db)
        publish_event(
            submission_id,
            {
                "submission_id": submission_id,
                "status": res["status"],
                "final_score": res["final_score"],
                "consistency_flag": res["consistency_flag"],
                "terminal": True,
            },
        )
        return res
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        # P9: a failed run must land on FAILED with a reason, never PROCESSING.
        sub.status = "FAILED"
        sub.failure_reason = str(e)[:500]
        db.commit()
        publish_event(submission_id, {"submission_id": submission_id, "status": "FAILED", "error": str(e), "terminal": True})
        raise HTTPException(500, f"Evaluation failed: {e}")


@router.post("/submissions/{submission_id}/retry", summary="Retry a failed evaluation")
def retry_submission(
    submission_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    """Re-queue a FAILED submission for evaluation (staff only)."""
    sub = db.get(Submission, submission_id)
    if not sub:
        raise HTTPException(404, "Submission not found")
    assignment = db.get(Assignment, sub.assignment_id)
    if not assignment or assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    if sub.status != "FAILED":
        raise HTTPException(409, f"Only FAILED submissions can be retried (current: {sub.status})")
    sub.status = "QUEUED"
    sub.failure_reason = None
    db.commit()
    background_tasks.add_task(eval_task, sub.id)
    return {"id": sub.id, "status": "QUEUED"}


@router.post("/assignments/{assignment_id}/evaluate-batch")
def evaluate_batch(
    assignment_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(staff),
    db: Session = Depends(get_db),
):
    """Staff only: trigger batch evaluation of all QUEUED submissions for this assignment."""
    assignment = db.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(404, "Assignment not found")
    if assignment.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")

    queued = db.query(Submission).filter_by(assignment_id=assignment_id, status="QUEUED").all()
    sub_ids = [s.id for s in queued]

    for sid in sub_ids:
        background_tasks.add_task(eval_task, sid)

    return {"assignment_id": assignment_id, "queued_count": len(sub_ids), "submission_ids": sub_ids}
