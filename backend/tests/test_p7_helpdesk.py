"""P7 gate: routing, internal-note privacy, resolve/rate/reopen window, SLA breach, stats, filters/assign."""
import shutil
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.database import SessionLocal
from app.main import app
from app.models.models import (
    AcademicYear,
    Course,
    Department,
    Division,
    Institution,
    Notification,
    Semester,
    StudentEnrollment,
    Ticket,
    TicketCategory,
    TicketComment,
    TicketEvent,
    User,
)

client = TestClient(app)
SUFFIX = uuid.uuid4().hex[:8]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_user(db, inst_id, name, who, role, dept_id=None):
    u = User(
        institution_id=inst_id, name=name, email=f"{who}-{SUFFIX}@x.test",
        password_hash=hash_password("secret123"), role=role, department_id=dept_id,
        is_active=True, approval_status="approved",
    )
    db.add(u); db.commit(); db.refresh(u)
    return u


def _login(user):
    r = client.post("/auth/login", json={"email": user.email, "password": "secret123"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _scaffold(tag):
    db = SessionLocal()
    try:
        inst = Institution(name=f"p7-{tag}-{SUFFIX}"); db.add(inst); db.commit()
        dept = Department(institution_id=inst.id, name="UG", code="UG"); db.add(dept); db.commit()
        dept2 = Department(institution_id=inst.id, name="Other", code="OT"); db.add(dept2); db.commit()
        course = Course(institution_id=inst.id, department_id=dept.id, name="BSc", code="BSC", wing="ug", term_type="semester")
        course2 = Course(institution_id=inst.id, department_id=dept2.id, name="BCom", code="BCOM", wing="ug", term_type="semester")
        year = AcademicYear(institution_id=inst.id, name="2026-27", is_current=True)
        db.add_all([course, course2, year]); db.commit()
        sem = Semester(academic_year_id=year.id, course_id=course.id, name="Sem 1", number=1); db.add(sem); db.commit()
        sem2 = Semester(academic_year_id=year.id, course_id=course2.id, name="Sem 1", number=1); db.add(sem2); db.commit()
        div = Division(semester_id=sem.id, name="A"); div2 = Division(semester_id=sem2.id, name="A")
        db.add_all([div, div2]); db.commit()

        admin = _mk_user(db, inst.id, "Admin One", f"{tag}-admin", "admin")
        hod = _mk_user(db, inst.id, "Hod Ug", f"{tag}-hod", "hod", dept_id=dept.id)
        tp = _mk_user(db, inst.id, "Tp Officer", f"{tag}-tp", "tp_officer")
        s1 = _mk_user(db, inst.id, "Asha Student", f"{tag}-s1", "student")
        s2 = _mk_user(db, inst.id, "Bala Other", f"{tag}-s2", "student")
        db.add(StudentEnrollment(institution_id=inst.id, user_id=s1.id, semester_id=sem.id, division_id=div.id))
        db.add(StudentEnrollment(institution_id=inst.id, user_id=s2.id, semester_id=sem2.id, division_id=div2.id))
        db.commit()
        tok = {"admin": _login(admin), "hod": _login(hod), "tp": _login(tp), "s1": _login(s1), "s2": _login(s2)}

        cats = {}
        for name, role, sla in [
            ("Marks Query", "hod", {"urgent": 2, "high": 4, "normal": 24, "low": 72}),
            ("Placement", "tp_officer", {"urgent": 4, "high": 8, "normal": 24, "low": 72}),
            ("Technical", "admin", {"urgent": 2, "high": 4, "normal": 12, "low": 48}),
        ]:
            r = client.post("/helpdesk/categories", json={"name": name, "default_assignee_role": role, "sla_hours": sla}, headers=_auth(tok["admin"]))
            assert r.status_code == 201, r.text
            cats[name] = r.json()["id"]
        return {
            "inst": inst.id, "tok": tok, "cats": cats,
            "hod_id": hod.id, "tp_id": tp.id, "s1_id": s1.id, "s2_id": s2.id,
        }
    finally:
        db.close()


def _wipe(inst_id):
    db = SessionLocal()
    try:
        files = [t.attachment_path for t in db.query(Ticket).filter_by(institution_id=inst_id).all() if t.attachment_path]
        db.query(TicketEvent).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(TicketComment).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Ticket).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(TicketCategory).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Notification).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        sem_ids = [s.id for s in db.query(Semester).join(Course).filter(Course.institution_id == inst_id).all()]
        if sem_ids:
            db.query(StudentEnrollment).filter(StudentEnrollment.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Division).filter(Division.semester_id.in_(sem_ids)).delete(synchronize_session=False)
            db.query(Semester).filter(Semester.id.in_(sem_ids)).delete(synchronize_session=False)
        db.query(AcademicYear).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Course).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(User).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Department).filter_by(institution_id=inst_id).delete(synchronize_session=False)
        db.query(Institution).filter_by(id=inst_id).delete(synchronize_session=False)
        db.commit()
        for path in files:
            if Path(path).is_absolute():
                shutil.rmtree(Path(path).parent, ignore_errors=True)
    finally:
        db.close()


def _create(s, cat="Marks Query", priority="urgent", subject="Marks doubt"):
    r = client.post("/helpdesk/tickets", json={
        "category_id": s["cats"][cat], "subject": subject, "description": subject + " details", "priority": priority,
    }, headers=_auth(s["tok"]["s1"]))
    assert r.status_code == 201, r.text
    return r.json()


def test_routing_internal_notes_rate_and_stats():
    s = _scaffold("flow")
    try:
        t = _create(s)
        assert t["assignee_id"] == s["hod_id"] and t["status"] == "assigned"
        assert t["sla_breached"] is False
        db = SessionLocal()
        try:
            assert db.query(Notification).filter_by(user_id=s["hod_id"]).count() >= 1
        finally:
            db.close()

        # rating before resolution is rejected
        assert client.post(f"/helpdesk/tickets/{t['id']}/rate", json={"rating": 5}, headers=_auth(s["tok"]["s1"])).status_code == 409

        r = client.post(f"/helpdesk/tickets/{t['id']}/comments", json={"body": "Checking your marks"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 201
        r = client.post(f"/helpdesk/tickets/{t['id']}/comments", json={"body": "INTERNAL-NOTE-XYZ", "is_internal": True}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 201 and r.json()["is_internal"] is True

        stu_view = client.get(f"/helpdesk/tickets/{t['id']}", headers=_auth(s["tok"]["s1"])).json()
        bodies = [c["body"] for c in stu_view["comments"]]
        assert "Checking your marks" in bodies and "INTERNAL-NOTE-XYZ" not in bodies
        assert stu_view["first_response_at"] is not None
        hod_view = client.get(f"/helpdesk/tickets/{t['id']}", headers=_auth(s["tok"]["hod"])).json()
        assert "INTERNAL-NOTE-XYZ" in [c["body"] for c in hod_view["comments"]]

        r = client.patch(f"/helpdesk/tickets/{t['id']}", json={"status": "resolved"}, headers=_auth(s["tok"]["hod"]))
        assert r.status_code == 200 and r.json()["status"] == "resolved" and r.json()["resolved_at"]
        r = client.post(f"/helpdesk/tickets/{t['id']}/rate", json={"rating": 5}, headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 200 and r.json()["rating"] == 5

        stats = client.get("/helpdesk/stats", headers=_auth(s["tok"]["admin"])).json()
        assert stats["total"] >= 1 and stats["by_status"].get("resolved", 0) >= 1
        assert stats["avg_first_response_hours"] >= 0
    finally:
        _wipe(s["inst"])


def test_placement_routing_reopen_window_and_breach():
    s = _scaffold("place")
    try:
        t = _create(s, cat="Placement", priority="normal", subject="Drive eligibility")
        assert t["assignee_id"] == s["tp_id"]
        # other student cannot see it
        assert client.get(f"/helpdesk/tickets/{t['id']}", headers=_auth(s["tok"]["s2"])).status_code == 403
        mine = client.get("/helpdesk/tickets?mine=true", headers=_auth(s["tok"]["s2"])).json()
        assert all(x["id"] != t["id"] for x in mine)

        r = client.patch(f"/helpdesk/tickets/{t['id']}", json={"status": "resolved"}, headers=_auth(s["tok"]["tp"]))
        assert r.status_code == 200
        # within window: reopen works
        r = client.post(f"/helpdesk/tickets/{t['id']}/reopen", headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 200 and r.json()["status"] == "reopened"
        # resolve again, backdate resolved_at beyond 7 days -> reopen rejected
        assert client.patch(f"/helpdesk/tickets/{t['id']}", json={"status": "resolved"}, headers=_auth(s["tok"]["tp"])).status_code == 200
        db = SessionLocal()
        try:
            row = db.get(Ticket, t["id"])
            row.resolved_at = datetime.now(timezone.utc) - timedelta(days=8)
            db.commit()
        finally:
            db.close()
        assert client.post(f"/helpdesk/tickets/{t['id']}/reopen", headers=_auth(s["tok"]["s1"])).status_code == 409

        # SLA breach flag + stats
        t2 = _create(s, cat="Technical", priority="low", subject="Portal bug")
        db = SessionLocal()
        try:
            row2 = db.get(Ticket, t2["id"])
            row2.sla_due_at = datetime.now(timezone.utc) - timedelta(hours=1)
            db.commit()
        finally:
            db.close()
        detail = client.get(f"/helpdesk/tickets/{t2['id']}", headers=_auth(s["tok"]["admin"])).json()
        assert detail["sla_breached"] is True
        stats = client.get("/helpdesk/stats", headers=_auth(s["tok"]["admin"])).json()
        assert stats["sla_breaches"] >= 1
    finally:
        _wipe(s["inst"])


def test_filters_assign_and_attachment():
    s = _scaffold("ops")
    try:
        hi = _create(s, cat="Technical", priority="high", subject="Cannot login")
        lo = _create(s, cat="Technical", priority="low", subject="UI suggestion")
        rows = client.get("/helpdesk/tickets?priority=high", headers=_auth(s["tok"]["admin"])).json()
        assert any(x["id"] == hi["id"] for x in rows) and all(x["id"] != lo["id"] for x in rows)

        # student cannot PATCH staff fields
        assert client.patch(f"/helpdesk/tickets/{hi['id']}", json={"status": "resolved"}, headers=_auth(s["tok"]["s1"])).status_code == 403
        # admin reassigns to TP officer
        r = client.patch(f"/helpdesk/tickets/{hi['id']}", json={"assignee_id": s["tp_id"]}, headers=_auth(s["tok"]["admin"]))
        assert r.status_code == 200 and r.json()["assignee_id"] == s["tp_id"]
        db = SessionLocal()
        try:
            assert db.query(Notification).filter_by(user_id=s["tp_id"]).count() >= 1
        finally:
            db.close()

        pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"
        r = client.post(f"/helpdesk/tickets/{hi['id']}/attachment", files={"file": ("shot.pdf", pdf, "application/pdf")}, headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 201, r.text
        r = client.post(f"/helpdesk/tickets/{hi['id']}/attachment", files={"file": ("x.txt", b"hello", "text/plain")}, headers=_auth(s["tok"]["s1"]))
        assert r.status_code == 400
    finally:
        _wipe(s["inst"])
