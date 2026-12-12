"""Performance analytics routes (Phase 13).

Composite = attendance 20% + marks 50% + assignments 20% + AI eval 10%.
Slices with no data are neutral (100) — see performance_analytics.

Access model:
- student    : /student (own) only.
- instructor : own + students they teach + their classes.
- admin/hod  : everything inside their institution.
"""
from statistics import mean

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.core.scope import (
    allowed_subject_ids,
    hod_department_id,
    require_division_in_scope,
)
from app.models.models import (
    Assignment,
    AttendanceRecord,
    AttendanceSession,
    Course,
    Department,
    Division,
    Evaluation,
    Mark,
    MarkComponent,
    Semester,
    StudentEnrollment,
    Subject,
    Submission,
    TeacherSubject,
    User,
)
from app.services.marks_engine import overall_pct, subject_pct
from app.services.performance_analytics import (
    NEUTRAL,
    classify,
    composite_score,
    flags_for,
    pct,
)

router = APIRouter(prefix="/analytics/performance", tags=["performance"])

staff = require_roles("admin", "hod")
staff_instructor = require_roles("instructor", "admin", "hod")


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _is_staff(user: User) -> bool:
    return user.role in ("admin", "hod")


def _division_institution(db: Session, division_id: str, institution_id: str) -> Division:
    div = db.get(Division, division_id)
    if not div:
        raise HTTPException(404, "Division not found")
    sem = db.get(Semester, div.semester_id)
    course = db.get(Course, sem.course_id) if sem else None
    if not sem or not course or course.institution_id != institution_id:
        raise HTTPException(403, "Wrong institution")
    return div


def _teaches(db: Session, instructor_id: str, student_id: str, institution_id: str) -> bool:
    pairs = db.query(TeacherSubject).filter_by(
        user_id=instructor_id, institution_id=institution_id).all()
    semesters = set()
    for t in pairs:
        sub = db.get(Subject, t.subject_id)
        if sub:
            semesters.add(sub.semester_id)
    if not semesters:
        return False
    return (
        db.query(StudentEnrollment)
        .filter(
            StudentEnrollment.user_id == student_id,
            StudentEnrollment.institution_id == institution_id,
            StudentEnrollment.semester_id.in_(semesters),
        )
        .first()
        is not None
    )


def _student_inputs(db: Session, student: User) -> dict:
    inst = student.institution_id
    enrs = db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=inst).all()
    div_ids = {e.division_id for e in enrs if e.division_id}
    sem_ids = {e.semester_id for e in enrs}

    # attendance: eligible sessions vs PRESENT marks
    sessions = db.query(AttendanceSession).filter_by(institution_id=inst).all()
    sub_ids = (
        {s.id for s in db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).all()}
        if sem_ids else set()
    )
    eligible = [s for s in sessions if s.division_id in div_ids or s.subject_id in sub_ids]
    elig_ids = [s.id for s in eligible]
    present = (
        db.query(AttendanceRecord).filter(
            AttendanceRecord.user_id == student.id,
            AttendanceRecord.session_id.in_(elig_ids),
            AttendanceRecord.status == "PRESENT",
        ).count() if elig_ids else 0
    )
    att = pct(present, len(elig_ids))

    # marks: per-subject weighted pct
    subjects = (
        db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).all()
        if sem_ids else []
    )
    comp_by_subj: dict[str, list] = {}
    for c in db.query(MarkComponent).filter(
        MarkComponent.institution_id == inst,
        MarkComponent.subject_id.in_([s.id for s in subjects]),
    ).all() if subjects else []:
        comp_by_subj.setdefault(c.subject_id, []).append(c)
    all_comp_ids = [c.id for cs in comp_by_subj.values() for c in cs]
    own_marks = (
        {m.component_id: m.marks_obtained for m in db.query(Mark).filter(
            Mark.user_id == student.id, Mark.component_id.in_(all_comp_ids)).all()}
        if all_comp_ids else {}
    )
    breakdown = []
    for s in subjects:
        comps = comp_by_subj.get(s.id, [])
        p = subject_pct([
            {"obtained": own_marks.get(c.id, 0), "max_marks": c.max_marks,
             "weight_pct": c.weight_pct} for c in comps
        ]) if comps else NEUTRAL
        breakdown.append({"subject_id": s.id, "subject_name": s.name, "pct": p})
    marks = overall_pct([b["pct"] for b in breakdown]) if breakdown else NEUTRAL

    # assignments: distinct submitted / total
    total_assign = db.query(Assignment).filter_by(institution_id=inst).count()
    submitted = (
        db.query(Submission.assignment_id)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .filter(Submission.user_id == student.id,
                Assignment.institution_id == inst)
        .distinct().count()
    )
    assign = pct(submitted, total_assign)

    # AI eval: mean of scored evaluations on own submissions
    scores = [
        r[0] for r in db.query(Evaluation.final_score)
        .join(Submission, Submission.id == Evaluation.submission_id)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .filter(Submission.user_id == student.id,
                Assignment.institution_id == inst,
                Evaluation.final_score.isnot(None)).all()
    ]
    ev = round(mean(scores), 2) if scores else NEUTRAL

    comp = composite_score(att, marks, assign, ev)
    return {
        "user_id": student.id,
        "student_name": student.name,
        "attendance_pct": att,
        "marks_pct": marks,
        "assignments_pct": assign,
        "eval_pct": ev,
        "composite": comp,
        "classification": classify(comp),
        "flags": flags_for(att, marks, comp),
        "subjects": breakdown,
    }


def _class_students(db: Session, division_id: str, institution_id: str) -> list[dict]:
    div = _division_institution(db, division_id, institution_id)
    sem = db.get(Semester, div.semester_id)
    enrs = db.query(StudentEnrollment).filter_by(
        semester_id=sem.id, division_id=div.id, institution_id=institution_id).all()
    users = (
        {u.id: u for u in db.query(User).filter(
            User.id.in_([e.user_id for e in enrs])).all()} if enrs else {}
    )
    return [_student_inputs(db, users[e.user_id]) for e in enrs if e.user_id in users]


# ---------------------------------------------------------------------------
# endpoints
# ---------------------------------------------------------------------------


@router.get("/student")
def own_performance(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _student_inputs(db, user)


@router.get("/student/{student_id}")
def student_performance(
    student_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    target = db.get(User, student_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(404, "Student not found")
    if user.role == "student" and target.id != user.id:
        raise HTTPException(403, "Students can only view their own performance")
    if user.role == "instructor" and not _teaches(db, user.id, target.id, user.institution_id):
        raise HTTPException(403, "You do not teach this student")
    res = _student_inputs(db, target)
    if user.role == "hod":
        allowed = allowed_subject_ids(db, user)
        if allowed is not None and not (allowed & {b["subject_id"] for b in res["subjects"]}):
            raise HTTPException(403, "Student takes no subject in your department")
    return res


@router.get("/class/{division_id}")
def class_performance(
    division_id: str,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    if user.role == "instructor" and not db.query(TeacherSubject).filter_by(
        user_id=user.id, division_id=division_id, institution_id=user.institution_id
    ).first():
        raise HTTPException(403, "You do not teach this class")
    require_division_in_scope(db, division_id, user)
    students = _class_students(db, division_id, user.institution_id)
    comps = [s["composite"] for s in students]
    return {
        "division_id": division_id,
        "count": len(students),
        "mean_composite": round(mean(comps), 2) if comps else 0.0,
        "flagged": [s for s in students if s["flags"]],
        "students": students,
    }


@router.get("/institute")
def institute_performance(user: User = Depends(staff), db: Session = Depends(get_db)):
    students = db.query(User).filter_by(
        institution_id=user.institution_id, role="student").all()
    results = [_student_inputs(db, s) for s in students]
    # HODs with a department see only students taking their subjects.
    dept = hod_department_id(user)
    if dept is not None:
        allowed = allowed_subject_ids(db, user) or set()
        results = [r for r in results
                   if allowed & {b["subject_id"] for b in r["subjects"]}]
    comps = [r["composite"] for r in results]

    # per-department means via enrollment -> semester -> course -> department
    dept_of: dict[str, str] = {}
    for e in db.query(StudentEnrollment).filter_by(institution_id=user.institution_id).all():
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if course and course.department_id:
            dept_of[e.user_id] = course.department_id
    by_dept: dict[str, list[float]] = {}
    for r in results:
        d = dept_of.get(r["user_id"])
        if d:
            by_dept.setdefault(d, []).append(r["composite"])
    depts = (
        {d.id: d.name for d in db.query(Department).filter(
            Department.id.in_(by_dept)).all()} if by_dept else {}
    )
    return {
        "count": len(results),
        "mean_composite": round(mean(comps), 2) if comps else 0.0,
        "flagged_count": sum(1 for r in results if r["flags"]),
        "departments": [
            {"department_id": d, "department_name": depts.get(d, "Unknown"),
             "students": len(v), "mean_composite": round(mean(v), 2)}
            for d, v in by_dept.items()
        ],
    }


@router.get("/flagged")
def flagged_students(
    user: User = Depends(staff_instructor), db: Session = Depends(get_db)
):
    if _is_staff(user):
        students = db.query(User).filter_by(
            institution_id=user.institution_id, role="student").all()
        results = [_student_inputs(db, s) for s in students]
        if hod_department_id(user) is not None:
            allowed = allowed_subject_ids(db, user) or set()
            results = [r for r in results
                       if allowed & {b["subject_id"] for b in r["subjects"]}]
    else:
        div_ids = {
            t.division_id for t in db.query(TeacherSubject).filter_by(
                user_id=user.id, institution_id=user.institution_id).all()
        }
        results = []
        for did in div_ids:
            results.extend(_class_students(db, did, user.institution_id))
    return [r for r in results if r["flags"]]
