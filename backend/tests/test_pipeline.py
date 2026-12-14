"""Phase 4 gate (integration): full graph on a real PDF, scorer + embeddings
MOCKED (no Groq, no 420MB download). Throwaway rows, FK-safe cleanup."""
import shutil
import uuid
from pathlib import Path

import fitz
from fastapi.testclient import TestClient

import app.services.embedder as embedder_mod
import app.services.scorer as scorer_mod
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    Assignment,
    ChunkEmbedding,
    DocChunk,
    Evaluation,
    EvaluationRun,
    FeedbackItem,
    Institution,
    Notification,
    Rubric,
    RubricCriterion,
    Submission,
    User,
)
from app.services.pipeline import run_evaluation

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]

CRITERIA = [
    {"name": "Quality", "weight": 60, "max_score": 30, "description": "Clean work"},
    {"name": "Depth", "weight": 40, "max_score": 20, "description": "Deep analysis"},
]

# deterministic fake vectors: chunk i -> one-hot-ish pattern
embedder_mod.embed_texts = lambda texts: [[float(i == j) for j in range(8)]  # noqa: E731
                                          for i, _ in enumerate(texts)]


def _pdf_bytes() -> bytes:
    doc = fitz.open()
    for n in range(3):
        page = doc.new_page()
        page.insert_text((72, 72), f"Paragraph {n} about clean quality work. " * 20)
    return doc.tobytes()


def _canned(run1, run2):
    def _score(rubric, chunks, rag=None, temperature=0.0, **kw):
        return run1 if temperature == 0.0 else run2
    return _score


def _setup(monkeypatch, run1, run2):
    monkeypatch.setattr(scorer_mod, "score_with_temperature", _canned(run1, run2))
    db = SessionLocal()
    try:
        inst = Institution(name=f"P-{SUFFIX}")
        db.add(inst)
        db.commit()
        iid = inst.id
    finally:
        db.close()

    def _user(who, role):
        email = f"{who}-{SUFFIX}@x.test"
        assert client.post("/auth/register", json={
            "institution_id": iid, "name": who, "email": email,
            "password": "secret123", "role": role}).status_code == 201
        if role in ("instructor", "hod"):
            _db = SessionLocal()
            try:
                _u = _db.query(User).filter_by(email=email).first()
                if _u:
                    _u.approval_status = "approved"
                    _db.commit()
            finally:
                _db.close()
        return client.post("/auth/login",
                           json={"email": email, "password": "secret123"}).json()["access_token"]

    ttok, stok = _user("pt", "instructor"), _user("ps", "student")
    rid = client.post("/rubrics", json={
        "name": "R", "assignment_type": "essay", "criteria": CRITERIA},
        headers={"Authorization": f"Bearer {ttok}"}).json()["id"]
    aide = client.post("/assignments", json={"name": "A", "rubric_id": rid},
                       headers={"Authorization": f"Bearer {ttok}"}).json()["id"]
    up = client.post("/submissions/upload", data={"assignment_id": aide},
                     files={"file": ("doc.pdf", _pdf_bytes(), "application/pdf")},
                     headers={"Authorization": f"Bearer {stok}"})
    assert up.status_code == 201
    return iid, ttok, stok, up.json()["id"]


def _teardown(iid: str):
    db = SessionLocal()
    try:
        db.query(Notification).filter_by(institution_id=iid).delete(synchronize_session=False)
        subs = db.query(Submission).join(User, User.id == Submission.user_id).filter(
            User.institution_id == iid).all()
        for s in subs:
            shutil.rmtree(Path(s.file_path).parent, ignore_errors=True)
        eval_ids = [e.id for e in db.query(Evaluation).join(
            Submission, Submission.id == Evaluation.submission_id).join(
            User, User.id == Submission.user_id).filter(User.institution_id == iid).all()]
        run_ids = [r.id for r in db.query(EvaluationRun).filter(
            EvaluationRun.evaluation_id.in_(eval_ids)).all()] if eval_ids else []
        if run_ids:
            db.query(FeedbackItem).filter(
                FeedbackItem.evaluation_run_id.in_(run_ids)).delete(synchronize_session=False)
        db.flush()
        if run_ids:
            db.query(EvaluationRun).filter(
                EvaluationRun.id.in_(run_ids)).delete(synchronize_session=False)
        chunk_ids = [c.id for c in db.query(DocChunk).join(
            Submission, Submission.id == DocChunk.submission_id).join(
            User, User.id == Submission.user_id).filter(User.institution_id == iid).all()]
        if chunk_ids:
            db.query(ChunkEmbedding).filter(
                ChunkEmbedding.chunk_id.in_(chunk_ids)).delete(synchronize_session=False)
        db.flush()
        if eval_ids:
            db.query(Evaluation).filter(Evaluation.id.in_(eval_ids)).delete(
                synchronize_session=False)
        if chunk_ids:
            db.query(DocChunk).filter(DocChunk.id.in_(chunk_ids)).delete(
                synchronize_session=False)
        db.query(Submission).filter(Submission.user_id.in_(
            db.query(User.id).filter_by(institution_id=iid))).delete(synchronize_session=False)
        db.flush()
        db.query(Assignment).filter_by(institution_id=iid).delete(synchronize_session=False)
        db.query(RubricCriterion).filter(RubricCriterion.rubric_id.in_(
            db.query(Rubric.id).filter_by(institution_id=iid))).delete(synchronize_session=False)
        db.flush()
        db.query(Rubric).filter_by(institution_id=iid).delete(synchronize_session=False)
        db.query(User).filter_by(institution_id=iid).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=iid).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _run_ids(db, crit_ids):
    return [{"criteria_id": cid, "score": 24 if i == 0 else 16,
             "justification": f"good-{cid[:4]}"} for i, cid in enumerate(crit_ids)]


def test_pipeline_consistent(monkeypatch):
    db = SessionLocal()
    try:
        crit_ids = None
        iid, _, stok, sid = None, None, None, None
        # need criterion ids for canned scores: create setup first with placeholder,
        # then rerun scorer with real ids — so: setup with generic, patch after reading DB
        iid, _, stok, sid = _setup(monkeypatch, [], [])
        crits = db.query(RubricCriterion).join(Rubric).join(
            Assignment, Assignment.rubric_id == Rubric.id).join(
            Submission, Submission.assignment_id == Assignment.id).filter(
            Submission.id == sid).all()
        crit_ids = [c.id for c in crits]
        canned = _run_ids(db, crit_ids)
        monkeypatch.setattr(scorer_mod, "score_with_temperature", _canned(canned, canned))

        out = run_evaluation(sid, db)
        assert out["status"] == "DONE" and out["consistency_flag"] is False
        assert out["final_score"] == round((24 + 16) / 50 * 100, 1)

        assert db.query(EvaluationRun).join(Evaluation).filter(
            Evaluation.submission_id == sid).count() == 2
        assert db.query(FeedbackItem).join(EvaluationRun).join(Evaluation).filter(
            Evaluation.submission_id == sid).count() == 2 * len(crit_ids)
        assert db.get(Submission, sid).status == "DONE"
        assert db.query(DocChunk).filter_by(submission_id=sid).count() >= 1

        mine = client.get("/submissions/mine",
                          headers={"Authorization": f"Bearer {stok}"}).json()
        row = next(x for x in mine if x["id"] == sid)
        assert row["evaluation"] == {"score": out["final_score"], "flagged": False}
    finally:
        _teardown(iid) if iid else None
        db.close()


def test_pipeline_flagged(monkeypatch):
    db = SessionLocal()
    iid = None
    try:
        iid, _, _, sid = _setup(monkeypatch, [], [])
        crits = db.query(RubricCriterion).join(Rubric).join(
            Assignment, Assignment.rubric_id == Rubric.id).join(
            Submission, Submission.assignment_id == Assignment.id).filter(
            Submission.id == sid).all()
        crit_ids = [c.id for c in crits]
        run1 = [{"criteria_id": cid, "score": 30 if i == 0 else 16, "justification": "x"}
                for i, cid in enumerate(crit_ids)]
        run2 = [{"criteria_id": cid, "score": 10 if i == 0 else 16, "justification": "y"}
                for i, cid in enumerate(crit_ids)]
        monkeypatch.setattr(scorer_mod, "score_with_temperature", _canned(run1, run2))

        out = run_evaluation(sid, db)
        assert out["status"] == "FLAGGED" and out["consistency_flag"] is True
        assert out["final_score"] is None
        assert db.get(Submission, sid).status == "FLAGGED"
    finally:
        _teardown(iid) if iid else None
        db.close()
