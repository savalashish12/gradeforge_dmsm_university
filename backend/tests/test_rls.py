"""Phase 8 gate: Multi-tenancy isolation and Row-Level Security (RLS) audit."""
import uuid
from pathlib import Path
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    Assignment,
    Evaluation,
    Institution,
    Rubric,
    RubricCriterion,
    Submission,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _setup_tenants():
    db = SessionLocal()
    try:
        # Institution A
        inst_a = Institution(name=f"Tenant-A-{SUFFIX}")
        # Institution B
        inst_b = Institution(name=f"Tenant-B-{SUFFIX}")
        db.add_all([inst_a, inst_b])
        db.commit()

        # Users for A & B
        client.post("/auth/register", json={
            "institution_id": inst_a.id, "name": "Teacher A", "email": f"a-{SUFFIX}@univ-a.edu",
            "password": "pass1234", "role": "instructor"
        })
        client.post("/auth/register", json={
            "institution_id": inst_b.id, "name": "Teacher B", "email": f"b-{SUFFIX}@univ-b.edu",
            "password": "pass1234", "role": "instructor"
        })

        if True:  # test helper: approve pending staff
            _db = SessionLocal()
            try:
                _u = _db.query(User).filter_by(email=f"a-{SUFFIX}@univ-a.edu").first()
                if _u:
                    _u.approval_status = "approved"
                    _db.commit()
            finally:
                _db.close()
        tok_a = client.post("/auth/login", json={"email": f"a-{SUFFIX}@univ-a.edu", "password": "pass1234"}).json()["access_token"]
        if True:  # test helper: approve pending staff
            _db = SessionLocal()
            try:
                _u = _db.query(User).filter_by(email=f"b-{SUFFIX}@univ-b.edu").first()
                if _u:
                    _u.approval_status = "approved"
                    _db.commit()
            finally:
                _db.close()
        tok_b = client.post("/auth/login", json={"email": f"b-{SUFFIX}@univ-b.edu", "password": "pass1234"}).json()["access_token"]

        user_b = db.query(User).filter_by(email=f"b-{SUFFIX}@univ-b.edu").first()

        # Data for Institution B
        rubric_b = Rubric(id=str(uuid.uuid4()), institution_id=inst_b.id, name="Rubric B", assignment_type="code", version=1)
        db.add(rubric_b)
        db.flush()

        crit_b = RubricCriterion(id=str(uuid.uuid4()), rubric_id=rubric_b.id, name="Logic", weight=100.0, max_score=100.0, description="Code logic")
        db.add(crit_b)
        db.flush()

        assign_b = Assignment(id=str(uuid.uuid4()), institution_id=inst_b.id, name="Assignment B", rubric_id=rubric_b.id)
        db.add(assign_b)
        db.flush()

        fpath = Path(f"F:/GradeForge/uploads/rls_{SUFFIX}.pdf")
        fpath.parent.mkdir(parents=True, exist_ok=True)
        fpath.write_text("tenant b document")

        sub_b = Submission(id=str(uuid.uuid4()), assignment_id=assign_b.id, user_id=user_b.id, file_path=str(fpath), status="DONE")
        db.add(sub_b)
        db.flush()

        eval_b = Evaluation(
            id=str(uuid.uuid4()),
            submission_id=sub_b.id,
            rubric_id=rubric_b.id,
            rubric_version=1,
            status="PUBLISHED",
            final_score=88.0,
            consistency_flag=False,
            final_feedback=[{"criteria_id": crit_b.id, "score": 88.0, "justification": "Clean"}]
        )
        db.add(eval_b)
        db.commit()

        return {
            "inst_a_id": inst_a.id,
            "inst_b_id": inst_b.id,
            "tok_a": tok_a,
            "tok_b": tok_b,
            "assign_b_id": assign_b.id,
            "sub_b_id": sub_b.id,
            "eval_b_id": eval_b.id,
            "rubric_b_id": rubric_b.id,
            "file_path": fpath,
        }
    finally:
        db.close()


def _teardown_tenants(fix):
    db = SessionLocal()
    try:
        if fix["file_path"].exists():
            fix["file_path"].unlink()
        db.query(Evaluation).filter_by(id=fix["eval_b_id"]).delete(synchronize_session=False)
        db.query(Submission).filter_by(id=fix["sub_b_id"]).delete(synchronize_session=False)
        db.query(Assignment).filter_by(id=fix["assign_b_id"]).delete(synchronize_session=False)
        db.query(RubricCriterion).delete(synchronize_session=False)
        db.query(Rubric).filter_by(id=fix["rubric_b_id"]).delete(synchronize_session=False)
        db.query(User).filter(User.institution_id.in_([fix["inst_a_id"], fix["inst_b_id"]])).delete(synchronize_session=False)
        db.query(Institution).filter(Institution.id.in_([fix["inst_a_id"], fix["inst_b_id"]])).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_cross_tenant_isolation_rls():
    fix = _setup_tenants()
    try:
        headers_a = {"Authorization": f"Bearer {fix['tok_a']}"}
        headers_b = {"Authorization": f"Bearer {fix['tok_b']}"}

        # 1. Institution B teacher can view B's assignment, submissions, evaluation, analytics
        assert client.get(f"/assignments/{fix['assign_b_id']}/submissions", headers=headers_b).status_code == 200
        assert client.get(f"/evaluations/{fix['eval_b_id']}", headers=headers_b).status_code == 200
        assert client.get(f"/analytics/assignment/{fix['assign_b_id']}", headers=headers_b).status_code == 200

        # 2. Institution A teacher attempts to access Institution B's resources -> 403 Forbidden!
        assert client.get(f"/assignments/{fix['assign_b_id']}/submissions", headers=headers_a).status_code == 403
        assert client.get(f"/evaluations/{fix['eval_b_id']}", headers=headers_a).status_code == 403
        assert client.get(f"/analytics/assignment/{fix['assign_b_id']}", headers=headers_a).status_code == 403
        assert client.get(f"/submissions/{fix['sub_b_id']}/file", headers=headers_a).status_code == 403
        assert client.get(f"/submissions/{fix['sub_b_id']}/stream", headers=headers_a).status_code == 403

        # 3. Cross-institution review modification is blocked
        assert client.patch(
            f"/evaluations/{fix['eval_b_id']}/review",
            json={"criteria_id": "dummy", "action": "ACCEPT"},
            headers=headers_a,
        ).status_code == 403

        # 4. Cross-institution evaluation publish is blocked
        assert client.post(
            f"/evaluations/{fix['eval_b_id']}/publish",
            headers=headers_a,
        ).status_code == 403
    finally:
        _teardown_tenants(fix)
