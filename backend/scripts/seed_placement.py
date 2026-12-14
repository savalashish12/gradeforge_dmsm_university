"""Seed P5 placement demo data (idempotent). Run after seed_dmsm.py:

  cd backend
  ..\\venv\\Scripts\\python.exe scripts\\seed_placement.py
"""
import os
import sys
from datetime import date, datetime, timezone

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.auth import hash_password  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.models.models import (  # noqa: E402
    AttendanceRecord,
    AttendanceSession,
    Company,
    Course,
    DriveApplication,
    Institution,
    Mark,
    MarkComponent,
    Placement,
    PlacementDrive,
    PlacementProfile,
    ResultPublication,
    StudentEnrollment,
    Subject,
    User,
)

DEMO_PASSWORD = "Demo@12345"


def _user(db, inst_id, email, name, role):
    u = db.query(User).filter_by(email=email).first()
    if not u:
        u = User(institution_id=inst_id, email=email, name=name, role=role,
                 password_hash=hash_password(DEMO_PASSWORD), is_active=True, approval_status="approved")
        db.add(u); db.flush()
    else:
        u.role = role; u.is_active = True; u.approval_status = "approved"
        u.password_hash = hash_password(DEMO_PASSWORD)
    return u


def _company(db, inst_id, name, **kw):
    c = db.query(Company).filter_by(institution_id=inst_id, name=name).first()
    if not c:
        c = Company(institution_id=inst_id, name=name, **kw)
        db.add(c); db.flush()
    return c


def _drive(db, inst_id, company, title, status, criteria, deadline=None, **kw):
    d = db.query(PlacementDrive).filter_by(institution_id=inst_id, company_id=company.id, title=title).first()
    if not d:
        d = PlacementDrive(institution_id=inst_id, company_id=company.id, title=title,
                           status=status, criteria=criteria, apply_deadline=deadline, **kw)
        db.add(d); db.flush()
    return d


def main():
    db = SessionLocal()
    try:
        inst = db.query(Institution).filter_by(name="DMSM University").first()
        if not inst:
            print("DMSM University not found — run seed_dmsm.py first")
            return
        ug = db.query(Course).filter_by(institution_id=inst.id, name="BSc Computer Science").first()
        pg = db.query(Course).filter_by(institution_id=inst.id, name="MCA").first()

        tp = _user(db, inst.id, "tp@dmsm.edu", "Training & Placement Officer", "tp_officer")
        tp.department_id = None

        tcs = _company(db, inst.id, "TCS", sector="IT Services", website="https://www.tcs.com")
        infosys = _company(db, inst.id, "Infosys", sector="IT Services", website="https://www.infosys.com")
        wipro = _company(db, inst.id, "Wipro", sector="IT Services", website="https://www.wipro.com")
        local = _company(db, inst.id, "LocalTech", sector="Product", website="https://example.com")

        d1 = _drive(db, inst.id, tcs, "TCS SDE Drive", "open",
                    {"allowed_wings": ["ug", "pg"], "min_cgpa": 6.0, "max_backlogs": 1, "min_attendance_pct": 60},
                    deadline=date(2027, 1, 31), job_role="Software Developer", package_min_lpa=6.0, package_max_lpa=9.0)
        d2 = _drive(db, inst.id, infosys, "Infosys Analyst Drive", "open",
                    {"allowed_wings": ["ug", "pg"], "min_cgpa": 9.0, "max_backlogs": 0, "min_attendance_pct": 75},
                    deadline=date(2027, 2, 28), job_role="Systems Analyst", package_min_lpa=5.0, package_max_lpa=7.0)
        _drive(db, inst.id, wipro, "Wipro Project Engineer Drive", "draft",
               {"allowed_programme_ids": [ug.id] if ug else [], "min_attendance_pct": 95},
               deadline=date(2027, 3, 31), job_role="Project Engineer")
        _drive(db, inst.id, local, "LocalTech Intern Drive", "closed",
               {"allowed_wings": ["ug", "pg"]}, deadline=date(2026, 1, 31), job_role="Intern")
        d5 = _drive(db, inst.id, tcs, "TCS PG Specialist Drive", "open",
                    {"allowed_wings": ["pg"], "min_cgpa": 5.0},
                    deadline=date(2027, 1, 31), job_role="Specialist Developer", package_min_lpa=8.0, package_max_lpa=12.0)

        def _stu(email):
            return db.query(User).filter_by(email=email).first()

        def _apply(drive, student, status):
            if not student:
                return None
            a = db.query(DriveApplication).filter_by(drive_id=drive.id, student_id=student.id).first()
            if not a:
                a = DriveApplication(institution_id=inst.id, drive_id=drive.id, student_id=student.id, status=status)
                db.add(a); db.flush()
            return a

        def _profile(student, status, skills=None):
            if not student:
                return None
            p = db.query(PlacementProfile).filter_by(student_id=student.id).first()
            if not p:
                p = PlacementProfile(institution_id=inst.id, student_id=student.id, status=status, skills=skills,
                                     registered_at=datetime.now(timezone.utc))
                db.add(p); db.flush()
            return p

        ug1 = _stu("student.ug1@dmsm.edu")
        ug2 = _stu("student.ug2@dmsm.edu")
        pg1 = _stu("student.pg1@dmsm.edu")

        for stu in (ug1, pg1):
            if not stu:
                continue
            for enr in db.query(StudentEnrollment).filter_by(user_id=stu.id).all():
                pubs = {
                    p.subject_id for p in db.query(ResultPublication).filter_by(
                        institution_id=inst.id, division_id=enr.division_id
                    ).all()
                }
                for subj in db.query(Subject).filter_by(semester_id=enr.semester_id).all():
                    if subj.id not in pubs:
                        continue
                    for comp in db.query(MarkComponent).filter_by(subject_id=subj.id).all():
                        m = db.query(Mark).filter_by(component_id=comp.id, user_id=stu.id).first()
                        if not m:
                            m = Mark(institution_id=inst.id, component_id=comp.id, user_id=stu.id,
                                     marks_obtained=comp.max_marks, recorded_by=tp.id)
                            db.add(m)
                        else:
                            m.marks_obtained = comp.max_marks
                for sess in db.query(AttendanceSession).filter_by(
                    institution_id=inst.id, division_id=enr.division_id, session_type="ENTRY"
                ).all():
                    if not db.query(AttendanceRecord).filter_by(session_id=sess.id, user_id=stu.id).first():
                        db.add(AttendanceRecord(institution_id=inst.id, session_id=sess.id,
                                                user_id=stu.id, status="PRESENT", method="key"))
            db.flush()

        _apply(d1, ug1, "applied")
        _apply(d1, ug2, "applied")
        _profile(ug1, "registered", skills="Python, SQL")
        placed_app = _apply(d5, pg1, "selected")
        _profile(pg1, "placed", skills="Java, Spring")
        if placed_app and not db.query(Placement).filter_by(application_id=placed_app.id).first():
            db.add(Placement(institution_id=inst.id, application_id=placed_app.id,
                             package_lpa=8.5, offer_date=date(2026, 6, 1), joined=True))

        db.commit()
        print("Placement seed complete.")
        print(f"T&P Officer: tp@dmsm.edu / {DEMO_PASSWORD}")
        print("Companies: TCS, Infosys, Wipro, LocalTech")
        print("Drives: TCS SDE (open), Infosys Analyst (open), Wipro (draft), LocalTech (closed), TCS PG Specialist (open)")
        print("Applications: ug1/ug2 -> TCS SDE (applied), pg1 -> TCS PG (placed)")
    finally:
        db.close()


if __name__ == "__main__":
    main()
