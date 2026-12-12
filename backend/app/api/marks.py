"""Marks & gradebook routes (Phase 11).

Components are teacher-configured per subject (name/max/weight/type).
Bulk entry upserts marks and writes an audit row to mark_changelog.

Access model:
- instructor : component CRUD + entry + summary/analytics only for subjects
  they are assigned to (TeacherSubject); never another subject.
- student    : /marks/mine* only — own rows, never another student's.
- admin/hod  : everything inside their institution.
Every query is scoped to the caller's institution_id.
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.core.scope import require_subject_in_scope
from app.models.models import (
    Course,
    Mark,
    MarkChangelog,
    MarkComponent,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)
from app.services.marks_engine import (
    calculate_grade,
    overall_pct,
    subject_class_stats,
    subject_pct,
)
from app.services.notification_service import notify_many

router = APIRouter(prefix="/marks", tags=["marks"])

staff_instructor = require_roles("instructor", "admin", "hod")


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _is_staff(user: User) -> bool:
    return user.role in ("admin", "hod")


def _chain(db: Session, subject: Subject) -> tuple[Semester, Course]:
    sem = db.get(Semester, subject.semester_id)
    course = db.get(Course, sem.course_id) if sem else None
    if not sem or not course:
        raise HTTPException(404, "Subject semester/course not found")
    return sem, course


def _subject_scope(db: Session, subject_id: str, user: User) -> Subject:
    sub = db.get(Subject, subject_id)
    if not sub:
        raise HTTPException(404, "Subject not found")
    _, course = _chain(db, sub)
    if course.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    return sub


def _component_scope(db: Session, component_id: str, user: User) -> MarkComponent:
    comp = db.get(MarkComponent, component_id)
    if not comp:
        raise HTTPException(404, "Component not found")
    if comp.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    return comp


def _require_teacher_of_subject(db: Session, subject_id: str, user: User) -> None:
    if _is_staff(user):
        return
    if user.role != "instructor":
        raise HTTPException(403, "Only the assigned teacher can manage these marks")
    assigned = (
        db.query(TeacherSubject)
        .filter_by(user_id=user.id, subject_id=subject_id)
        .first()
    )
    if not assigned:
        raise HTTPException(403, "You are not assigned to this subject")


def _require_enrolled(db: Session, subject: Subject, student_id: str, institution_id: str) -> None:
    sem, _ = _chain(db, subject)
    enr = (
        db.query(StudentEnrollment)
        .filter_by(user_id=student_id, semester_id=sem.id, institution_id=institution_id)
        .first()
    )
    if not enr:
        raise HTTPException(403, "Student is not enrolled in this subject's semester")


def _comp_out(c: MarkComponent) -> dict:
    return {
        "id": c.id,
        "subject_id": c.subject_id,
        "name": c.name,
        "max_marks": c.max_marks,
        "weight_pct": c.weight_pct,
        "component_type": c.component_type,
    }


# ---------------------------------------------------------------------------
# component CRUD
# ---------------------------------------------------------------------------


class ComponentIn(BaseModel):
    subject_id: str
    name: str
    max_marks: float
    weight_pct: float = 0.0
    component_type: str = "OTHER"


def _validate_component_body(body: ComponentIn) -> None:
    if not body.name.strip():
        raise HTTPException(400, "Component name is required")
    if body.max_marks <= 0:
        raise HTTPException(400, "max_marks must be positive")
    if not 0 <= body.weight_pct <= 100:
        raise HTTPException(400, "weight_pct must be between 0 and 100")


@router.post("/components", status_code=201)
def create_component(
    body: ComponentIn,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    _validate_component_body(body)
    _subject_scope(db, body.subject_id, user)
    _require_teacher_of_subject(db, body.subject_id, user)
    require_subject_in_scope(db, body.subject_id, user)
    c = MarkComponent(
        institution_id=user.institution_id,
        subject_id=body.subject_id,
        name=body.name.strip(),
        max_marks=body.max_marks,
        weight_pct=body.weight_pct,
        component_type=body.component_type.strip().upper() or "OTHER",
    )
    db.add(c)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A component with this name already exists for the subject")
    db.refresh(c)
    return _comp_out(c)


@router.get("/components")
def list_components(
    subject_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sub = _subject_scope(db, subject_id, user)
    if user.role == "instructor":
        _require_teacher_of_subject(db, subject_id, user)
    elif user.role == "student":
        _require_enrolled(db, sub, user.id, user.institution_id)
    require_subject_in_scope(db, subject_id, user)
    rows = (
        db.query(MarkComponent)
        .filter_by(subject_id=subject_id)
        .order_by(MarkComponent.created_at)
        .all()
    )
    return [_comp_out(c) for c in rows]


@router.put("/components/{component_id}")
def update_component(
    component_id: str,
    body: ComponentIn,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    _validate_component_body(body)
    c = _component_scope(db, component_id, user)
    _require_teacher_of_subject(db, c.subject_id, user)
    require_subject_in_scope(db, c.subject_id, user)
    if body.subject_id != c.subject_id:
        _subject_scope(db, body.subject_id, user)
        _require_teacher_of_subject(db, body.subject_id, user)
        require_subject_in_scope(db, body.subject_id, user)
    top = (
        db.query(Mark)
        .filter_by(component_id=c.id)
        .order_by(Mark.marks_obtained.desc())
        .first()
    )
    if top and body.max_marks < top.marks_obtained:
        raise HTTPException(
            400,
            f"max_marks cannot go below the highest recorded mark ({top.marks_obtained})",
        )
    c.subject_id = body.subject_id
    c.name = body.name.strip()
    c.max_marks = body.max_marks
    c.weight_pct = body.weight_pct
    c.component_type = body.component_type.strip().upper() or "OTHER"
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A component with this name already exists for the subject")
    db.refresh(c)
    return _comp_out(c)


@router.delete("/components/{component_id}", status_code=204)
def delete_component(
    component_id: str,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    c = _component_scope(db, component_id, user)
    _require_teacher_of_subject(db, c.subject_id, user)
    require_subject_in_scope(db, c.subject_id, user)
    if db.query(Mark).filter_by(component_id=c.id).first():
        raise HTTPException(409, "Cannot delete a component that already has marks")
    db.delete(c)
    db.commit()


# ---------------------------------------------------------------------------
# bulk entry (upsert + changelog)
# ---------------------------------------------------------------------------


class EntryRow(BaseModel):
    user_id: str
    marks_obtained: float


class EntryIn(BaseModel):
    component_id: str
    rows: list[EntryRow]


@router.post("/entry")
def enter_marks(
    body: EntryIn,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    if not body.rows:
        raise HTTPException(400, "No rows to enter")
    comp = _component_scope(db, body.component_id, user)
    _require_teacher_of_subject(db, comp.subject_id, user)
    require_subject_in_scope(db, comp.subject_id, user)
    sub = db.get(Subject, comp.subject_id)

    # Validate everything before writing anything.
    students: dict[str, User] = {}
    for r in body.rows:
        if not 0 <= r.marks_obtained <= comp.max_marks:
            raise HTTPException(
                400,
                f"marks_obtained must be between 0 and {comp.max_marks}",
            )
        stu = db.get(User, r.user_id)
        if not stu or stu.institution_id != user.institution_id:
            raise HTTPException(404, f"Student not found: {r.user_id}")
        if stu.role != "student":
            raise HTTPException(400, "Only student users can receive marks")
        _require_enrolled(db, sub, r.user_id, user.institution_id)
        students[r.user_id] = stu

    created = updated = unchanged = 0
    for r in body.rows:
        m = (
            db.query(Mark)
            .filter_by(component_id=comp.id, user_id=r.user_id)
            .first()
        )
        if not m:
            m = Mark(
                institution_id=user.institution_id,
                component_id=comp.id,
                user_id=r.user_id,
                marks_obtained=r.marks_obtained,
                recorded_by=user.id,
            )
            db.add(m)
            db.flush()
            db.add(MarkChangelog(
                mark_id=m.id, action="CREATE",
                old_value=None, new_value=r.marks_obtained, changed_by=user.id,
            ))
            created += 1
        elif m.marks_obtained == r.marks_obtained:
            unchanged += 1
        else:
            old = m.marks_obtained
            m.marks_obtained = r.marks_obtained
            m.recorded_by = user.id
            db.add(MarkChangelog(
                mark_id=m.id, action="UPDATE",
                old_value=old, new_value=r.marks_obtained, changed_by=user.id,
            ))
            updated += 1
    db.commit()
    # Phase 12 trigger: each touched student hears about the new marks.
    touched = list({r.user_id for r in body.rows})
    notify_many(db, touched, f"Marks entered: {comp.name} ({sub.name})",
                f"Your marks for {comp.name} (max {comp.max_marks}) are out.",
                "MARKS", link=f"marks:{comp.subject_id}")
    db.commit()
    return {"component_id": comp.id, "created": created, "updated": updated, "unchanged": unchanged}


# ---------------------------------------------------------------------------
# student: own marks
# ---------------------------------------------------------------------------


def _own_subject_view(db: Session, user: User, subject: Subject) -> dict:
    comps = db.query(MarkComponent).filter_by(subject_id=subject.id).all()
    comp_ids = [c.id for c in comps]
    marks = (
        {m.component_id: m.marks_obtained for m in db.query(Mark).filter(
            Mark.component_id.in_(comp_ids), Mark.user_id == user.id,
        ).all()}
        if comp_ids
        else {}
    )
    rows = [
        {
            "component_id": c.id,
            "component_name": c.name,
            "component_type": c.component_type,
            "max_marks": c.max_marks,
            "weight_pct": c.weight_pct,
            "obtained": marks.get(c.id),
        }
        for c in comps
    ]
    pct = subject_pct([
        {"obtained": marks.get(c.id, 0), "max_marks": c.max_marks, "weight_pct": c.weight_pct}
        for c in comps
    ])
    return {
        "subject_id": subject.id,
        "subject_name": subject.name,
        "components": rows,
        "pct": pct,
        "grade": calculate_grade(pct),
    }


@router.get("/mine")
def my_marks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have personal marks")
    enrs = db.query(StudentEnrollment).filter_by(
        user_id=user.id, institution_id=user.institution_id
    ).all()
    sem_ids = {e.semester_id for e in enrs}
    subjects = (
        db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).order_by(Subject.name).all()
        if sem_ids
        else []
    )
    views = [_own_subject_view(db, user, s) for s in subjects]
    pcts = [v["pct"] for v in views]
    overall = overall_pct(pcts)
    return {"subjects": views, "overall_pct": overall, "overall_grade": calculate_grade(overall)}


@router.get("/mine/semester/{semester_id}")
def my_semester_marks(
    semester_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    if user.role != "student":
        raise HTTPException(403, "Only students have personal marks")
    sem = db.get(Semester, semester_id)
    if not sem:
        raise HTTPException(404, "Semester not found")
    _require_enrolled_for_semester(db, sem, user)
    subjects = db.query(Subject).filter_by(semester_id=sem.id).order_by(Subject.name).all()
    views = [_own_subject_view(db, user, s) for s in subjects]
    pcts = [v["pct"] for v in views]
    overall = overall_pct(pcts)
    return {
        "semester_id": sem.id,
        "semester_name": sem.name,
        "subjects": views,
        "overall_pct": overall,
        "overall_grade": calculate_grade(overall),
    }


def _require_enrolled_for_semester(db: Session, sem: Semester, user: User) -> None:
    enr = (
        db.query(StudentEnrollment)
        .filter_by(user_id=user.id, semester_id=sem.id, institution_id=user.institution_id)
        .first()
    )
    if not enr:
        raise HTTPException(403, "You are not enrolled in this semester")


# ---------------------------------------------------------------------------
# teacher/staff: subject summary + analytics
# ---------------------------------------------------------------------------


def _subject_roster_view(db: Session, subject: Subject) -> tuple[list[dict], list[dict]]:
    sem, _ = _chain(db, subject)
    comps = db.query(MarkComponent).filter_by(subject_id=subject.id).all()
    enrs = db.query(StudentEnrollment).filter_by(semester_id=sem.id).all()
    uids = [e.user_id for e in enrs]
    users = (
        {u.id: u.name for u in db.query(User).filter(User.id.in_(uids)).all()}
        if uids
        else {}
    )
    comp_ids = [c.id for c in comps]
    by_student: dict[str, dict[str, float]] = {}
    if comp_ids and uids:
        for m in db.query(Mark).filter(
            Mark.component_id.in_(comp_ids), Mark.user_id.in_(uids)
        ).all():
            by_student.setdefault(m.user_id, {})[m.component_id] = m.marks_obtained
    students = []
    for uid in uids:
        rows = [
            {"obtained": by_student.get(uid, {}).get(c.id, 0),
             "max_marks": c.max_marks, "weight_pct": c.weight_pct}
            for c in comps
        ]
        pct = subject_pct(rows)
        students.append({
            "user_id": uid,
            "student_name": users.get(uid, "Unknown"),
            "pct": pct,
            "grade": calculate_grade(pct),
            "marks": {
                c.id: by_student.get(uid, {}).get(c.id) for c in comps
            },
        })
    return [_comp_out(c) for c in comps], students


@router.get("/subject/{subject_id}/summary")
def subject_summary(
    subject_id: str,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    sub = _subject_scope(db, subject_id, user)
    _require_teacher_of_subject(db, subject_id, user)
    require_subject_in_scope(db, subject_id, user)
    comps, students = _subject_roster_view(db, sub)
    stats = subject_class_stats([s["pct"] for s in students])
    return {
        "subject_id": sub.id,
        "subject_name": sub.name,
        "components": comps,
        "students": students,
        "stats": stats,
    }


@router.get("/analytics/subject/{subject_id}")
def subject_analytics(
    subject_id: str,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    sub = _subject_scope(db, subject_id, user)
    _require_teacher_of_subject(db, subject_id, user)
    require_subject_in_scope(db, subject_id, user)
    comps, students = _subject_roster_view(db, sub)
    by_comp: dict[str, list[float]] = {c["id"]: [] for c in comps}
    for s in students:
        for cid, val in s["marks"].items():
            if val is not None:
                by_comp[cid].append(val)
    comp_avgs = []
    for c in comps:
        vals = by_comp[c["id"]]
        comp_avgs.append({
            "component_id": c["id"],
            "component_name": c["name"],
            "max_marks": c["max_marks"],
            "average": round(sum(vals) / len(vals), 2) if vals else None,
            "entries": len(vals),
        })
    stats = subject_class_stats([s["pct"] for s in students])
    dist = [{"grade": g, "count": n} for g, n in sorted(stats["grade_distribution"].items())]
    return {
        "subject_id": sub.id,
        "subject_name": sub.name,
        "stats": stats,
        "grade_distribution": dist,
        "component_averages": comp_avgs,
    }


@router.get("/changelog")
def mark_changelog(
    subject_id: str,
    limit: int = 50,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    """Audit trail for one subject: who changed what mark, old → new, when."""
    sub = _subject_scope(db, subject_id, user)
    _require_teacher_of_subject(db, subject_id, user)
    require_subject_in_scope(db, subject_id, user)
    limit = max(1, min(limit, 200))

    comp_ids = [c.id for c in db.query(MarkComponent).filter_by(subject_id=sub.id).all()]
    if not comp_ids:
        return {"subject_id": sub.id, "subject_name": sub.name, "entries": []}

    rows = (
        db.query(MarkChangelog, Mark, MarkComponent, User)
        .join(Mark, Mark.id == MarkChangelog.mark_id)
        .join(MarkComponent, MarkComponent.id == Mark.component_id)
        .join(User, User.id == Mark.user_id)
        .filter(Mark.component_id.in_(comp_ids))
        .order_by(MarkChangelog.created_at.desc())
        .limit(limit)
        .all()
    )
    changer_ids = {cl.changed_by for cl, _, _, _ in rows}
    changers = {u.id: u.name for u in db.query(User).filter(User.id.in_(changer_ids)).all()} if changer_ids else {}
    return {
        "subject_id": sub.id,
        "subject_name": sub.name,
        "entries": [
            {
                "id": cl.id,
                "at": cl.created_at.isoformat() if cl.created_at else None,
                "action": cl.action,
                "student_name": student.name,
                "component_name": comp.name,
                "max_marks": comp.max_marks,
                "old_value": cl.old_value,
                "new_value": cl.new_value,
                "changed_by": changers.get(cl.changed_by, "—"),
            }
            for cl, _, comp, student in rows
        ],
    }
