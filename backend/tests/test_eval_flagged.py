"""Gap-fill gate: flagged evaluation review queue."""
import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import Assignment, Evaluation, Institution, Rubric, Submission, User

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _seed() -> dict:
    db = SessionLocal()
    try:
        inst = Institution(name=f"FQ-{SUFFIX}")
        db.add(inst)
        db.flush()
        mk = lambda role, email: User(institution_id=inst.id, name=role, email=email,
                                     password_hash=hash_password("password123"), role=role)
        teacher = mk("instructor", f"t-{SUFFIX}@mail.com")
        student = mk("student", f"s-{SUFFIX}@mail.com")
        db.add_all([teacher, student])
        db.flush()
        a1 = Assignment(institution_id=inst.id, name="Essay 1")
        a2 = Assignment(institution_id=inst.id, name="Essay 2")
        db.add_all([a1, a2])
        db.flush()
        rubric = Rubric(institution_id=inst.id, name="Essay Rubric")
        db.add(rubric)
        db.flush()
        s1 = Submission(assignment_id=a1.id, user_id=student.id, file_path="/tmp/a.pdf", status="FLAGGED")
        s2 = Submission(assignment_id=a2.id, user_id=student.id, file_path="/tmp/b.pdf", status="PUBLISHED")
        s3 = Submission(assignment_id=a1.id, user_id=student.id, file_path="/tmp/c.pdf", status="DONE")
        db.add_all([s1, s2, s3])
        db.flush()
        e1 = Evaluation(submission_id=s1.id, rubric_id=rubric.id, rubric_version=1, status="FLAGGED",
                        final_score=62.5, consistency_flag=True)
        e2 = Evaluation(submission_id=s2.id, rubric_id=rubric.id, rubric_version=1, status="PUBLISHED",
                        final_score=88.0, consistency_flag=True)
        e3 = Evaluation(submission_id=s3.id, rubric_id=rubric.id, rubric_version=1, status="DONE",
                        final_score=75.0, consistency_flag=False)
        db.add_all([e1, e2, e3])
        db.commit()
        return {"inst": inst.id, "teacher": teacher.id, "student": student.id,
                "evals": [e1.id, e2.id, e3.id], "subs": [s1.id, s2.id, s3.id],
                "assignments": [a1.id, a2.id], "rubric": rubric.id}
    finally:
        db.close()


def _wipe(ids: dict):
    db = SessionLocal()
    try:
        db.query(Evaluation).filter(Evaluation.id.in_(ids["evals"])).delete(synchronize_session=False)
        db.query(Submission).filter(Submission.id.in_(ids["subs"])).delete(synchronize_session=False)
        db.query(Assignment).filter(Assignment.id.in_(ids["assignments"])).delete(synchronize_session=False)
        db.query(Rubric).filter_by(id=ids["rubric"]).delete()
        db.query(User).filter(User.id.in_([ids["teacher"], ids["student"]])).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=ids["inst"]).delete()
        db.commit()
    finally:
        db.close()


def test_flagged_queue_all_pending_done():
    ids = _seed()
    try:
        token = client.post("/auth/login", json={"email": f"t-{SUFFIX}@mail.com", "password": "password123"}).json()["access_token"]
        h = {"Authorization": f"Bearer {token}"}

        all_rows = client.get("/evaluations/flagged?status=all", headers=h).json()
        assert {r["status"] for r in all_rows} == {"FLAGGED", "PUBLISHED"}
        assert len(all_rows) == 2  # consistent DONE eval excluded
        row = next(r for r in all_rows if r["status"] == "FLAGGED")
        assert row["assignment_name"] == "Essay 1"
        assert row["student_name"] == "student"
        assert row["final_score"] == 62.5
        assert row["reviewed"] is False

        pending = client.get("/evaluations/flagged?status=pending", headers=h).json()
        assert [r["status"] for r in pending] == ["FLAGGED"]

        done = client.get("/evaluations/flagged?status=done", headers=h).json()
        assert [r["status"] for r in done] == ["PUBLISHED"]

        bad = client.get("/evaluations/flagged?status=bogus", headers=h)
        assert bad.status_code == 400
    finally:
        _wipe(ids)


def test_flagged_queue_staff_only_and_isolated():
    ids = _seed()
    try:
        stu_token = client.post("/auth/login", json={"email": f"s-{SUFFIX}@mail.com", "password": "password123"}).json()["access_token"]
        assert client.get("/evaluations/flagged", headers={"Authorization": f"Bearer {stu_token}"}).status_code == 403
        assert client.get("/evaluations/flagged").status_code in (401, 403)

        # Other institution's staff sees nothing.
        db = SessionLocal()
        try:
            inst2 = Institution(name=f"FQ2-{SUFFIX}")
            db.add(inst2)
            db.flush()
            t2 = User(institution_id=inst2.id, name="t2", email=f"t2-{SUFFIX}@mail.com",
                      password_hash=hash_password("password123"), role="instructor")
            db.add(t2)
            db.commit()
            inst2_id, t2_id = inst2.id, t2.id
        finally:
            db.close()
        t2_token = client.post("/auth/login", json={"email": f"t2-{SUFFIX}@mail.com", "password": "password123"}).json()["access_token"]
        assert client.get("/evaluations/flagged", headers={"Authorization": f"Bearer {t2_token}"}).json() == []
        db = SessionLocal()
        try:
            db.query(User).filter_by(id=t2_id).delete()
            db.query(Institution).filter_by(id=inst2_id).delete()
            db.commit()
        finally:
            db.close()
    finally:
        _wipe(ids)


def test_flagged_route_not_shadowed_by_detail_route():
    """Regression: /flagged must not be swallowed by /{evaluation_id}."""
    ids = _seed()
    try:
        token = client.post("/auth/login", json={"email": f"t-{SUFFIX}@mail.com", "password": "password123"}).json()["access_token"]
        r = client.get("/evaluations/flagged", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        assert isinstance(r.json(), list)
    finally:
        _wipe(ids)
