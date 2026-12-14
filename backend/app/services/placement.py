"""P5 eligibility engine: CGPA/backlogs (P1), attendance % (performance), wing/programme/batch rules."""
from sqlalchemy.orm import Session

from app.models.models import (
    AcademicYear,
    Course,
    PlacementDrive,
    Semester,
    StudentEnrollment,
    User,
)
from app.services.marks_engine import cgpa as _cgpa, pass_mark


def student_context(db: Session, student: User) -> dict:
    """Placement-relevant facts about a student (published marks only)."""
    from app.api.marks import _student_published_subjects, _own_subject_view
    from app.api.performance import _student_inputs

    ctx = {
        "wing": None,
        "course_id": None,
        "course_name": None,
        "cgpa": None,
        "backlog_count": 0,
        "backlogs": [],
        "attendance_pct": None,
        "batch_year": None,
    }
    pairs = _student_published_subjects(db, student)
    inputs = []
    for sub, _div in pairs:
        view = _own_subject_view(db, student, sub)
        inputs.append({"pct": view["pct"], "credits": view["credits"]})
        ctx["wing"] = ctx["wing"] or view.get("wing")
        if view["pct"] < pass_mark(view.get("wing")):
            ctx["backlog_count"] += 1
            ctx["backlogs"].append(view["subject_name"])
    if ctx["wing"] and ctx["wing"] != "junior":
        ctx["cgpa"] = _cgpa(inputs, ctx["wing"])

    enrs = db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all()
    for e in enrs:
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if not course:
            continue
        ctx["course_id"] = course.id
        ctx["course_name"] = course.name
        ctx["wing"] = ctx["wing"] or course.wing
        year = db.get(AcademicYear, sem.academic_year_id) if sem else None
        if year and year.end_date and course.duration_years:
            year_index = min(course.duration_years, max(1, ((sem.number or 1) + 1) // 2))
            ctx["batch_year"] = year.end_date.year + max(0, course.duration_years - year_index)
        break

    try:
        ctx["attendance_pct"] = _student_inputs(db, student)["attendance_pct"]
    except Exception:
        ctx["attendance_pct"] = None
    return ctx


def eligibility(db: Session, student: User, drive: PlacementDrive) -> dict:
    criteria = drive.criteria or {}
    ctx = student_context(db, student)
    reasons: list[str] = []

    if ctx["wing"] == "junior":
        reasons.append("Junior College students are not eligible for placements")

    allowed_wings = criteria.get("allowed_wings") or []
    if allowed_wings and ctx["wing"] not in allowed_wings:
        reasons.append(f"Only {', '.join(str(w).upper() for w in allowed_wings)} programmes are eligible (you are {(ctx['wing'] or 'unknown').upper()})")

    allowed_programmes = criteria.get("allowed_programme_ids") or []
    if allowed_programmes and ctx["course_id"] not in allowed_programmes:
        reasons.append("Your programme is not eligible for this drive")

    min_cgpa = criteria.get("min_cgpa")
    if min_cgpa is not None:
        if ctx["cgpa"] is None:
            reasons.append("CGPA is not available yet (no published results)")
        elif ctx["cgpa"] < float(min_cgpa):
            reasons.append(f"CGPA {ctx['cgpa']} is below the minimum {min_cgpa}")

    max_backlogs = criteria.get("max_backlogs")
    if max_backlogs is not None and ctx["backlog_count"] > int(max_backlogs):
        reasons.append(f"You have {ctx['backlog_count']} backlog(s); maximum allowed is {max_backlogs}")

    min_att = criteria.get("min_attendance_pct")
    if min_att is not None and ctx["attendance_pct"] is not None and ctx["attendance_pct"] < float(min_att):
        reasons.append(f"Attendance {ctx['attendance_pct']}% is below the minimum {min_att}%")

    batch_year = criteria.get("batch_year")
    if batch_year is not None and ctx["batch_year"] is not None and int(batch_year) != int(ctx["batch_year"]):
        reasons.append(f"This drive is for the {batch_year} batch (yours: {ctx['batch_year']})")

    return {
        "eligible": not reasons,
        "reasons": reasons,
        "wing": ctx["wing"],
        "course_id": ctx["course_id"],
        "course_name": ctx["course_name"],
        "cgpa": ctx["cgpa"],
        "backlog_count": ctx["backlog_count"],
        "backlogs": ctx["backlogs"],
        "attendance_pct": ctx["attendance_pct"],
        "batch_year": ctx["batch_year"],
    }
