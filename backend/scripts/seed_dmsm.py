"""Seed DMSM University (single institution) + demo accounts/structure.

Run (from F:\\GradeForge):
  cd backend
  ..\\venv\\Scripts\\python.exe scripts\\seed_dmsm.py

Idempotent: re-running updates/ensures records; it does not duplicate.
"""
from __future__ import annotations

import os
import sys
from datetime import date, datetime, timezone

# allow running as a script from backend/
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.auth import hash_password  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.models.models import (  # noqa: E402
    AcademicYear,
    Assignment,
    Course,
    Department,
    Division,
    Institution,
    MarkComponent,
    Rubric,
    RubricCriterion,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)


DEMO_PASSWORD = "Demo@12345"
INST_NAME = "DMSM University"


def _now():
    return datetime.now(timezone.utc)


def get_or_create(db, model, where: dict, defaults: dict | None = None):
    obj = db.query(model).filter_by(**where).first()
    if obj:
        for k, v in (defaults or {}).items():
            setattr(obj, k, v)
        return obj, False
    obj = model(**where, **(defaults or {}))
    db.add(obj)
    db.flush()
    return obj, True


def upsert_user(db, inst_id, *, email, name, role, dept_id=None, roll=None, active=True):
    u = db.query(User).filter_by(email=email).first()
    if not u:
        u = User(
            institution_id=inst_id,
            email=email,
            name=name,
            role=role,
            password_hash=hash_password(DEMO_PASSWORD),
            department_id=dept_id,
            roll_number=roll,
            is_active=active,
            approval_status="approved",
        )
        db.add(u)
        db.flush()
        return u, True
    u.institution_id = inst_id
    u.name = name
    u.role = role
    u.department_id = dept_id
    u.roll_number = roll
    u.is_active = active
    u.approval_status = "approved"
    # keep existing password if already set; ensure known demo password
    u.password_hash = hash_password(DEMO_PASSWORD)
    return u, False


def main():
    db = SessionLocal()
    created = []
    try:
        inst = db.query(Institution).filter(Institution.name == INST_NAME).first()
        if not inst:
            inst = Institution(name=INST_NAME, domain="dmsm.edu")
            db.add(inst)
            db.flush()
            created.append("institution")
        else:
            inst.domain = inst.domain or "dmsm.edu"

        # Departments / wings-as-departments (kept compatible with current schema)
        depts = {}
        for name, code in [
            ("Junior College (11-12)", "JR"),
            ("UG - Computer Science", "UG-CS"),
            ("PG - Computer Applications", "PG-CA"),
        ]:
            d, _ = get_or_create(db, Department, {"institution_id": inst.id, "name": name}, {"code": code})
            depts[name] = d

        # Courses / programmes
        jr, _ = get_or_create(db, Course, {"institution_id": inst.id, "name": "HSC Science (11-12)"}, {"department_id": depts["Junior College (11-12)"].id, "code": "HSC-SCI", "duration_years": 2, "wing": "junior", "term_type": "annual"})
        ug, _ = get_or_create(db, Course, {"institution_id": inst.id, "name": "BSc Computer Science"}, {"department_id": depts["UG - Computer Science"].id, "code": "BSC-CS", "duration_years": 3, "wing": "ug", "term_type": "semester"})
        pg, _ = get_or_create(db, Course, {"institution_id": inst.id, "name": "MCA"}, {"department_id": depts["PG - Computer Applications"].id, "code": "MCA", "duration_years": 2, "wing": "pg", "term_type": "semester"})
        for c,w,tt in [(jr,"junior","annual"),(ug,"ug","semester"),(pg,"pg","semester")]:
            c.wing, c.term_type = w, tt

        ay, _ = get_or_create(db, AcademicYear, {"institution_id": inst.id, "name": "2025-26"}, {"start_date": date(2025, 6, 1), "end_date": date(2026, 5, 31), "is_current": True})
        # mark only this as current
        for other in db.query(AcademicYear).filter(AcademicYear.institution_id == inst.id).all():
            other.is_current = (other.id == ay.id)

        # Semesters (annual represented as one term for Junior)
        sem_jr, _ = get_or_create(db, Semester, {"academic_year_id": ay.id, "course_id": jr.id, "number": 1}, {"name": "Std 11-12 Annual"})
        sem_ug, _ = get_or_create(db, Semester, {"academic_year_id": ay.id, "course_id": ug.id, "number": 1}, {"name": "Sem 1"})
        sem_pg, _ = get_or_create(db, Semester, {"academic_year_id": ay.id, "course_id": pg.id, "number": 1}, {"name": "Sem 1"})

        # Divisions
        div_jr, _ = get_or_create(db, Division, {"semester_id": sem_jr.id, "name": "11-Sci-A"})
        div_ug, _ = get_or_create(db, Division, {"semester_id": sem_ug.id, "name": "BSc-CS-A"})
        div_pg, _ = get_or_create(db, Division, {"semester_id": sem_pg.id, "name": "MCA-A"})

        # Subjects
        subjects = {}
        for sem, name, code, credits in [
            (sem_jr, "Physics (11)", "PHY11", 4),
            (sem_ug, "Programming Fundamentals", "UGCS101", 4),
            (sem_pg, "Data Structures", "MCA101", 4),
        ]:
            s, _ = get_or_create(db, Subject, {"semester_id": sem.id, "code": code}, {"name": name, "credits": credits})
            s.name = name
            subjects[code] = s

        # Users
        admin, _ = upsert_user(db, inst.id, email="admin@dmsm.edu", name="DMSM Admin", role="admin", active=True)
        hod, _ = upsert_user(db, inst.id, email="hod.cs@dmsm.edu", name="HOD Computer Science", role="hod", dept_id=depts["UG - Computer Science"].id, active=True)
        _hod_jc, _ = upsert_user(db, inst.id, email="hod.jc@dmsm.edu", name="HOD Junior College", role="hod", dept_id=depts["Junior College (11-12)"].id, active=True)
        com_dept = next((d for d in depts.values() if "commerce" in d.name.lower() or "bcom" in (d.code or "").lower()), None)
        if com_dept is not None:
            upsert_user(db, inst.id, email="hod.com@dmsm.edu", name="HOD Commerce", role="hod", dept_id=com_dept.id, active=True)
        else:
            print("SKIPPED hod.com@dmsm.edu: Commerce department not found in current data")
        t_jr, _ = upsert_user(db, inst.id, email="teacher.jr@dmsm.edu", name="Junior College Teacher", role="instructor", dept_id=depts["Junior College (11-12)"].id, active=True)
        t_ug, _ = upsert_user(db, inst.id, email="teacher.ug@dmsm.edu", name="UG CS Teacher", role="instructor", dept_id=depts["UG - Computer Science"].id, active=True)
        t_pg, _ = upsert_user(db, inst.id, email="teacher.pg@dmsm.edu", name="PG MCA Teacher", role="instructor", dept_id=depts["PG - Computer Applications"].id, active=True)

        students = []
        for i in range(1, 6):
            u, _ = upsert_user(db, inst.id, email=f"student.jr{i}@dmsm.edu", name=f"JR Student {i}", role="student", roll=f"JR11-{i:02d}", active=True)
            students.append((u, sem_jr, div_jr))
        for i in range(1, 6):
            u, _ = upsert_user(db, inst.id, email=f"student.ug{i}@dmsm.edu", name=f"UG Student {i}", role="student", roll=f"UGCS-{i:02d}", active=True)
            students.append((u, sem_ug, div_ug))
        for i in range(1, 6):
            u, _ = upsert_user(db, inst.id, email=f"student.pg{i}@dmsm.edu", name=f"PG Student {i}", role="student", roll=f"MCA-{i:02d}", active=True)
            students.append((u, sem_pg, div_pg))

        db.flush()

        # Teacher assignments
        for teacher, subj, div in [
            (t_jr, subjects["PHY11"], div_jr),
            (t_ug, subjects["UGCS101"], div_ug),
            (t_pg, subjects["MCA101"], div_pg),
        ]:
            get_or_create(db, TeacherSubject, {"user_id": teacher.id, "subject_id": subj.id, "division_id": div.id}, {"institution_id": inst.id})

        # Student enrollments
        for stu, sem, div in students:
            enr, _ = get_or_create(db, StudentEnrollment, {"user_id": stu.id, "semester_id": sem.id}, {"institution_id": inst.id, "division_id": div.id})
            enr.institution_id = inst.id
            enr.division_id = div.id

        # Mark components per subject (basic)
        for subj, comps in [
            (subjects["PHY11"], [("Unit Test", 50, 30, "internal"), ("Practical", 50, 20, "practical"), ("Terminal Exam", 100, 50, "external")]),
            (subjects["UGCS101"], [("Internal 1", 20, 20, "internal"), ("Internal 2", 20, 20, "internal"), ("Assignment", 10, 10, "assignment"), ("External", 100, 50, "external")]),
            (subjects["MCA101"], [("Internal", 30, 30, "internal"), ("Seminar/Assignment", 20, 20, "assignment"), ("External", 100, 50, "external")]),
        ]:
            for name, max_m, wt, ctype in comps:
                get_or_create(db, MarkComponent, {"subject_id": subj.id, "name": name}, {"institution_id": inst.id, "max_marks": max_m, "weight_pct": wt, "component_type": ctype})

        # Sample rubric + assignment
        rubric, _ = get_or_create(db, Rubric, {"institution_id": inst.id, "name": "DMSM Default Rubric"}, {"assignment_type": "essay", "version": 1})
        if not db.query(RubricCriterion).filter_by(rubric_id=rubric.id).first():
            for name, wt, desc in [("Content", 40, "Correctness and coverage"), ("Structure", 30, "Organization and clarity"), ("Analysis", 30, "Reasoning and examples")]:
                db.add(RubricCriterion(rubric_id=rubric.id, name=name, weight=wt, max_score=10, description=desc))
        get_or_create(db, Assignment, {"institution_id": inst.id, "name": "DS Assignment 1"}, {"rubric_id": rubric.id})
        get_or_create(db, Assignment, {"institution_id": inst.id, "name": "Programming Assignment 1"}, {"rubric_id": rubric.id})

        db.commit()
        print("Seed complete.")
        print(f"Institution: {INST_NAME} ({inst.id})")
        print(f"Admin: admin@dmsm.edu / {DEMO_PASSWORD}")
        print(f"HOD: hod.cs@dmsm.edu / {DEMO_PASSWORD}")
        print(f"HOD JC: hod.jc@dmsm.edu / {DEMO_PASSWORD}")
        print(f"Teachers: teacher.jr@dmsm.edu, teacher.ug@dmsm.edu, teacher.pg@dmsm.edu / {DEMO_PASSWORD}")
        print(f"Students: student.jr1-5@dmsm.edu, student.ug1-5@dmsm.edu, student.pg1-5@dmsm.edu / {DEMO_PASSWORD}")
        print("Note: teacher/hod self-registrations via UI now require admin approval; seeded staff are active.")
    finally:
        db.close()


if __name__ == "__main__":
    main()