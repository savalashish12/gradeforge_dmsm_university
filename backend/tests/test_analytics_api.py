"""Phase 7 gate: Analytics API tests (histogram, deltas, workload reduction)."""
import uuid
from pathlib import Path
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    Assignment,
    Evaluation,
    EvaluationRun,
    FeedbackItem,
    Institution,
    Rubric,
    RubricCriterion,
    Submission,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _setup_analytics_fixture():
    db = SessionLocal()
    try:
        inst = Institution(name=f"Inst-Analytics-{SUFFIX}")
        db.add(inst)
        db.commit()
        iid = inst.id

        i_email = f"instructor-analytics-{SUFFIX}@test.com"
        client.post("/auth/register", json={
            "institution_id": iid, "name": "Prof Analytics", "email": i_email,
            "password": "pass1234", "role": "instructor"
        })
        _u = db.query(User).filter_by(email=i_email).first()
        if _u:
            _u.approval_status = "approved"
            db.commit()
        i_tok = client.post("/auth/login", json={"email": i_email, "password": "pass1234"}).json()["access_token"]
        i_user = db.query(User).filter_by(email=i_email).first()

        rubric = Rubric(id=str(uuid.uuid4()), institution_id=iid, name="Analytics Rubric", assignment_type="report", version=1)
        db.add(rubric)
        db.flush()

        c1 = RubricCriterion(id=str(uuid.uuid4()), rubric_id=rubric.id, name="Structure", weight=50.0, max_score=50.0, description="Organization")
        c2 = RubricCriterion(id=str(uuid.uuid4()), rubric_id=rubric.id, name="Content", weight=50.0, max_score=50.0, description="Depth")
        db.add_all([c1, c2])
        db.flush()

        assignment = Assignment(id=str(uuid.uuid4()), institution_id=iid, name="Report 1", rubric_id=rubric.id)
        db.add(assignment)
        db.flush()

        # Create 3 submissions with different scores & flags:
        # Sub 1: Score 85, consistent (auto-approved)
        # Sub 2: Score 45, consistent (auto-approved)
        # Sub 3: Score 70, flagged (delta 12 on c2)
        sub_ids = []
        eval_ids = []
        for idx, (sc, flag, s1_c2, s2_c2) in enumerate([
            (85.0, False, 42.0, 43.0),
            (45.0, False, 22.0, 23.0),
            (70.0, True, 38.0, 26.0),
        ]):
            fpath = Path(f"F:/GradeForge/uploads/dummy_{SUFFIX}_{idx}.pdf")
            fpath.parent.mkdir(parents=True, exist_ok=True)
            fpath.write_text("content")

            sub = Submission(id=str(uuid.uuid4()), assignment_id=assignment.id, user_id=i_user.id, file_path=str(fpath), status="DONE" if not flag else "FLAGGED")
            db.add(sub)
            db.flush()
            sub_ids.append(sub.id)

            ev = Evaluation(
                id=str(uuid.uuid4()),
                submission_id=sub.id,
                rubric_id=rubric.id,
                rubric_version=1,
                status="DONE" if not flag else "FLAGGED",
                final_score=sc,
                consistency_flag=flag,
                final_feedback=[
                    {"criteria_id": c1.id, "score": sc / 2, "justification": "Good"},
                    {"criteria_id": c2.id, "score": sc / 2, "justification": "Detailed"},
                ]
            )
            db.add(ev)
            db.flush()
            eval_ids.append(ev.id)

            r1 = EvaluationRun(id=str(uuid.uuid4()), evaluation_id=ev.id, run_number=1, temperature=0.0, model="llama-3.3-70b-versatile")
            r2 = EvaluationRun(id=str(uuid.uuid4()), evaluation_id=ev.id, run_number=2, temperature=0.3, model="llama-3.3-70b-versatile")
            db.add_all([r1, r2])
            db.flush()

            db.add_all([
                FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r1.id, criteria_id=c1.id, score=sc / 2, justification="Thesis"),
                FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r1.id, criteria_id=c2.id, score=s1_c2, justification="Content 1"),
                FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r2.id, criteria_id=c1.id, score=sc / 2, justification="Thesis"),
                FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r2.id, criteria_id=c2.id, score=s2_c2, justification="Content 2"),
            ])

        db.commit()

        return {
            "iid": iid,
            "i_tok": i_tok,
            "i_email": i_email,
            "assignment_id": assignment.id,
            "rubric_id": rubric.id,
            "sub_ids": sub_ids,
            "eval_ids": eval_ids,
            "c1_id": c1.id,
            "c2_id": c2.id,
        }
    finally:
        db.close()


def _teardown_analytics_fixture(fix):
    db = SessionLocal()
    try:
        db.query(FeedbackItem).filter(FeedbackItem.criteria_id.in_([fix["c1_id"], fix["c2_id"]])).delete(synchronize_session=False)
        db.query(EvaluationRun).filter(EvaluationRun.evaluation_id.in_(fix["eval_ids"])).delete(synchronize_session=False)
        db.query(Evaluation).filter(Evaluation.id.in_(fix["eval_ids"])).delete(synchronize_session=False)
        db.query(Submission).filter(Submission.id.in_(fix["sub_ids"])).delete(synchronize_session=False)
        db.query(Assignment).filter_by(id=fix["assignment_id"]).delete(synchronize_session=False)
        db.query(RubricCriterion).filter_by(rubric_id=fix["rubric_id"]).delete(synchronize_session=False)
        db.query(Rubric).filter_by(id=fix["rubric_id"]).delete(synchronize_session=False)
        db.query(User).filter_by(email=fix["i_email"]).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=fix["iid"]).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_analytics_metrics_and_distribution():
    fix = _setup_analytics_fixture()
    try:
        headers = {"Authorization": f"Bearer {fix['i_tok']}"}

        # 1. Assignment analytics
        res = client.get(f"/analytics/assignment/{fix['assignment_id']}", headers=headers)
        assert res.status_code == 200
        data = res.json()

        assert data["total_submissions"] == 3
        assert data["evaluated_count"] == 3
        assert data["avg_score"] == round((85.0 + 45.0 + 70.0) / 3, 1)

        # Workload metrics
        workload = data["workload"]
        assert workload["auto_approved"] == 2
        assert workload["flagged"] == 1
        assert workload["overhead_reduction_pct"] == round((2 / 3) * 100, 1)

        # Score distribution buckets check
        dist = {item["range"]: item["count"] for item in data["score_distribution"]}
        assert dist["41-50"] == 1  # 45.0
        assert dist["61-70"] == 1  # 70.0
        assert dist["81-90"] == 1  # 85.0
        assert dist["0-10"] == 0

        # Latency metrics
        assert data["latency_metrics"]["p50_seconds"] < 120
        assert data["latency_metrics"]["p95_seconds"] < 120

        # Criteria breakdown
        assert len(data["criteria_breakdown"]) == 2

        # 2. Institution-wide analytics
        inst_res = client.get("/analytics/institution", headers=headers)
        assert inst_res.status_code == 200
        inst_data = inst_res.json()
        assert inst_data["institution_id"] == fix["iid"]
        assert inst_data["total_submissions"] == 3
        assert inst_data["auto_approved_count"] == 2
        assert inst_data["flagged_count"] == 1
    finally:
        _teardown_analytics_fixture(fix)
