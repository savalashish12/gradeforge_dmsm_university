"""Phase 6 gate: SSE streaming and background task runner."""
import uuid
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.models import Assignment, Institution, Rubric, RubricCriterion, Submission, User
from app.tasks.runner import batch_eval_task, eval_task, publish_event, subscribe_submission

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _setup_queue_fixture():
    db = SessionLocal()
    try:
        inst = Institution(name=f"Inst-Queue-{SUFFIX}")
        db.add(inst)
        db.commit()
        iid = inst.id

        s_email = f"student-queue-{SUFFIX}@test.com"
        i_email = f"instructor-queue-{SUFFIX}@test.com"
        client.post("/auth/register", json={
            "institution_id": iid, "name": "Student Q", "email": s_email,
            "password": "pass1234", "role": "student"
        })
        client.post("/auth/register", json={
            "institution_id": iid, "name": "Instructor Q", "email": i_email,
            "password": "pass1234", "role": "instructor"
        })
        if True:  # test helper: approve pending staff
            _db = SessionLocal()
            try:
                _u = _db.query(User).filter_by(email=s_email).first()
                if _u:
                    _u.approval_status = "approved"
                    _db.commit()
            finally:
                _db.close()
        s_tok = client.post("/auth/login", json={"email": s_email, "password": "pass1234"}).json()["access_token"]
        if True:  # test helper: approve pending staff
            _db = SessionLocal()
            try:
                _u = _db.query(User).filter_by(email=i_email).first()
                if _u:
                    _u.approval_status = "approved"
                    _db.commit()
            finally:
                _db.close()
        i_tok = client.post("/auth/login", json={"email": i_email, "password": "pass1234"}).json()["access_token"]

        s_user = db.query(User).filter_by(email=s_email).first()

        rubric = Rubric(id=str(uuid.uuid4()), institution_id=iid, name="Q Rubric", assignment_type="essay", version=1)
        db.add(rubric)
        db.flush()

        c1 = RubricCriterion(id=str(uuid.uuid4()), rubric_id=rubric.id, name="Thesis", weight=100.0, max_score=100.0, description="Thesis")
        db.add(c1)
        db.flush()

        assignment = Assignment(id=str(uuid.uuid4()), institution_id=iid, name="Assignment Q", rubric_id=rubric.id)
        db.add(assignment)
        db.flush()

        dummy_file = Path(f"F:/GradeForge/uploads/dummy_q_{SUFFIX}.pdf")
        dummy_file.parent.mkdir(parents=True, exist_ok=True)
        dummy_file.write_text("dummy")

        sub = Submission(id=str(uuid.uuid4()), assignment_id=assignment.id, user_id=s_user.id, file_path=str(dummy_file), status="QUEUED")
        db.add(sub)
        db.commit()

        return {
            "iid": iid,
            "s_tok": s_tok,
            "i_tok": i_tok,
            "s_email": s_email,
            "i_email": i_email,
            "rubric_id": rubric.id,
            "assignment_id": assignment.id,
            "submission_id": sub.id,
            "file_path": dummy_file,

        }
    finally:
        db.close()


def _teardown_queue_fixture(fix):
    db = SessionLocal()
    try:
        if fix["file_path"].exists():
            fix["file_path"].unlink()
        db.query(Submission).filter_by(id=fix["submission_id"]).delete(synchronize_session=False)
        db.flush()
        db.query(Assignment).filter_by(id=fix["assignment_id"]).delete(synchronize_session=False)
        db.flush()
        db.query(RubricCriterion).filter_by(rubric_id=fix["rubric_id"]).delete(synchronize_session=False)
        db.query(Rubric).filter_by(id=fix["rubric_id"]).delete(synchronize_session=False)
        db.flush()
        db.query(User).filter(User.email.in_([fix["s_email"], fix["i_email"]])).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=fix["iid"]).delete(synchronize_session=False)
        db.commit()

    finally:
        db.close()


@pytest.mark.asyncio
async def test_sse_subscribe_generator():
    events = [e async for e in subscribe_submission("sub-dummy-123", "QUEUED", once=True)]
    assert len(events) >= 1
    assert "QUEUED" in events[0]
    assert "data:" in events[0]


def test_batch_eval_and_file_download(monkeypatch):
    monkeypatch.setattr("app.api.submissions.eval_task", lambda sid: None)
    fix = _setup_queue_fixture()
    try:
        s_headers = {"Authorization": f"Bearer {fix['s_tok']}"}
        i_headers = {"Authorization": f"Bearer {fix['i_tok']}"}

        # 1. Batch eval endpoint accepts request and returns queued submissions
        batch_res = client.post(
            f"/assignments/{fix['assignment_id']}/evaluate-batch",
            headers=i_headers,
        )
        assert batch_res.status_code == 200
        data = batch_res.json()
        assert data["queued_count"] == 1
        assert fix["submission_id"] in data["submission_ids"]


        # 2. File download endpoint works
        file_res = client.get(f"/submissions/{fix['submission_id']}/file", headers=s_headers)
        assert file_res.status_code == 200
        assert file_res.content == b"dummy"
    finally:
        _teardown_queue_fixture(fix)
