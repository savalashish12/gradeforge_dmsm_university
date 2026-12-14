"""Phase 5 gate: Human Review & Publish flow. Throwaway rows, cleaned up after."""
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
    HumanReview,
    Institution,
    Notification,
    Rubric,
    RubricCriterion,
    Submission,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _setup_review_fixture():
    db = SessionLocal()
    try:
        inst = Institution(name=f"Inst-Rev-{SUFFIX}")
        db.add(inst)
        db.commit()
        iid = inst.id

        # Student and Instructor
        s_email = f"student-{SUFFIX}@test.com"
        i_email = f"instructor-{SUFFIX}@test.com"
        client.post("/auth/register", json={
            "institution_id": iid, "name": "Test Student", "email": s_email,
            "password": "pass1234", "role": "student"
        })
        client.post("/auth/register", json={
            "institution_id": iid, "name": "Test Instructor", "email": i_email,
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

        student_row = db.query(User).filter_by(email=s_email).first()

        # Rubric with 2 criteria
        rubric = Rubric(id=str(uuid.uuid4()), institution_id=iid, name="Essay Rubric", assignment_type="essay", version=1)
        db.add(rubric)
        db.flush()

        c1 = RubricCriterion(id=str(uuid.uuid4()), rubric_id=rubric.id, name="Thesis", weight=50.0, max_score=50.0, description="Clear thesis statement")
        c2 = RubricCriterion(id=str(uuid.uuid4()), rubric_id=rubric.id, name="Evidence", weight=50.0, max_score=50.0, description="Supporting evidence")
        db.add_all([c1, c2])
        db.flush()

        # Assignment
        assignment = Assignment(id=str(uuid.uuid4()), institution_id=iid, name="Essay 1", rubric_id=rubric.id)
        db.add(assignment)
        db.flush()

        # Submission
        dummy_file = Path(f"F:/GradeForge/uploads/test_{SUFFIX}.pdf")
        dummy_file.parent.mkdir(parents=True, exist_ok=True)
        dummy_file.write_text("dummy")

        sub = Submission(id=str(uuid.uuid4()), assignment_id=assignment.id, user_id=student_row.id, file_path=str(dummy_file), status="FLAGGED")
        db.add(sub)
        db.flush()

        # Evaluation (Flagged)
        ev = Evaluation(
            id=str(uuid.uuid4()),
            submission_id=sub.id,
            rubric_id=rubric.id,
            rubric_version=1,
            status="FLAGGED",
            final_score=70.0,
            consistency_flag=True,
            final_feedback=[
                {"criteria_id": c1.id, "score": 40.0, "justification": "Strong thesis"},
                {"criteria_id": c2.id, "score": 30.0, "justification": "Weak evidence"},
            ]
        )
        db.add(ev)
        db.flush()

        # Evaluation runs (run 1 & run 2)
        r1 = EvaluationRun(id=str(uuid.uuid4()), evaluation_id=ev.id, run_number=1, temperature=0.0, model="llama-3.3-70b-versatile")
        r2 = EvaluationRun(id=str(uuid.uuid4()), evaluation_id=ev.id, run_number=2, temperature=0.3, model="llama-3.3-70b-versatile")
        db.add_all([r1, r2])
        db.flush()

        # Feedback items: Run 1 vs Run 2 with delta > 8 on criteria 2
        db.add_all([
            FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r1.id, criteria_id=c1.id, score=42.0, justification="Good thesis"),
            FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r1.id, criteria_id=c2.id, score=38.0, justification="Moderate evidence"),
            FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r2.id, criteria_id=c1.id, score=40.0, justification="Thesis clear"),
            FeedbackItem(id=str(uuid.uuid4()), evaluation_run_id=r2.id, criteria_id=c2.id, score=25.0, justification="Insufficient evidence"),  # delta = 13
        ])
        db.commit()

        return {
            "iid": iid,
            "s_tok": s_tok,
            "i_tok": i_tok,
            "s_email": s_email,
            "i_email": i_email,
            "assignment_id": assignment.id,
            "rubric_id": rubric.id,
            "c1_id": c1.id,
            "c2_id": c2.id,
            "submission_id": sub.id,
            "evaluation_id": ev.id,
            "file_path": dummy_file,
        }
    finally:
        db.close()


def _teardown_review_fixture(fix):
    db = SessionLocal()
    try:
        if fix["file_path"].exists():
            fix["file_path"].unlink()
        db.query(Notification).filter_by(institution_id=fix["iid"]).delete(synchronize_session=False)
        db.query(HumanReview).filter_by(evaluation_id=fix["evaluation_id"]).delete(synchronize_session=False)
        db.query(FeedbackItem).filter(FeedbackItem.criteria_id.in_([fix["c1_id"], fix["c2_id"]])).delete(synchronize_session=False)
        db.query(EvaluationRun).filter_by(evaluation_id=fix["evaluation_id"]).delete(synchronize_session=False)
        db.query(Evaluation).filter_by(id=fix["evaluation_id"]).delete(synchronize_session=False)
        db.query(Submission).filter_by(id=fix["submission_id"]).delete(synchronize_session=False)
        db.query(Assignment).filter_by(id=fix["assignment_id"]).delete(synchronize_session=False)
        db.query(RubricCriterion).filter_by(rubric_id=fix["rubric_id"]).delete(synchronize_session=False)
        db.query(Rubric).filter_by(id=fix["rubric_id"]).delete(synchronize_session=False)
        db.query(User).filter(User.email.in_([fix["s_email"], fix["i_email"]])).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=fix["iid"]).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_human_review_and_publish_gate():
    fix = _setup_review_fixture()
    try:
        i_headers = {"Authorization": f"Bearer {fix['i_tok']}"}
        s_headers = {"Authorization": f"Bearer {fix['s_tok']}"}

        # 1. Student cannot access flagged evaluation (not yet published)
        s_res = client.get(f"/evaluations/{fix['evaluation_id']}", headers=s_headers)
        assert s_res.status_code == 403

        # 2. Instructor can view full evaluation details
        i_res = client.get(f"/evaluations/{fix['evaluation_id']}", headers=i_headers)
        assert i_res.status_code == 200
        data = i_res.json()
        assert data["id"] == fix["evaluation_id"]
        assert data["status"] == "FLAGGED"
        assert data["consistency_flag"] is True
        assert len(data["runs"]) == 2
        assert data["all_reviewed"] is False

        # 3. Publish blocked when unreviewed criteria remain
        pub_fail = client.post(f"/evaluations/{fix['evaluation_id']}/publish", headers=i_headers)
        assert pub_fail.status_code == 400
        assert "unreviewed criteria remain" in pub_fail.json()["detail"]

        # 4. Review criterion 1 (ACCEPT)
        r1_res = client.patch(
            f"/evaluations/{fix['evaluation_id']}/review",
            json={"criteria_id": fix["c1_id"], "action": "ACCEPT", "publish": False},
            headers=i_headers,
        )
        assert r1_res.status_code == 200
        assert r1_res.json()["all_reviewed"] is False

        # Still cannot publish
        pub_fail2 = client.post(f"/evaluations/{fix['evaluation_id']}/publish", headers=i_headers)
        assert pub_fail2.status_code == 400

        # 5. Review criterion 2 (EDIT score to 35.0) and trigger publish
        r2_res = client.patch(
            f"/evaluations/{fix['evaluation_id']}/review",
            json={
                "criteria_id": fix["c2_id"],
                "action": "EDIT",
                "edited_score": 35.0,
                "notes": "Evidence is acceptable after re-reading section 2",
                "publish": True,
            },
            headers=i_headers,
        )
        assert r2_res.status_code == 200
        assert r2_res.json()["published"] is True
        assert r2_res.json()["status"] == "PUBLISHED"
        # Score calculation: criteria 1 accepted (40.0) + criteria 2 edited (35.0) = 75 / 100 = 75.0%
        assert r2_res.json()["final_score"] == 75.0

        # 6. Student can now view published evaluation
        s_pub_res = client.get(f"/evaluations/{fix['evaluation_id']}", headers=s_headers)
        assert s_pub_res.status_code == 200
        s_data = s_pub_res.json()
        assert s_data["status"] == "PUBLISHED"
        assert s_data["final_score"] == 75.0
        assert len(s_data["reviews"]) == 2

        # 7. Assignment submissions list endpoint works
        list_res = client.get(f"/assignments/{fix['assignment_id']}/submissions", headers=i_headers)
        assert list_res.status_code == 200
        subs_list = list_res.json()
        assert len(subs_list) == 1
        assert subs_list[0]["evaluation_id"] == fix["evaluation_id"]
        assert subs_list[0]["final_score"] == 75.0
        assert subs_list[0]["status"] == "PUBLISHED"
    finally:
        _teardown_review_fixture(fix)
