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
    Division,
    Mark,
    MarkChangelog,
    MarkComponent,
    ResultPublication,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)
from app.services.marks_engine import (
    calculate_grade,
    cgpa,
    grade_for,
    overall_pct,
    pass_mark,
    subject_class_stats,
    subject_pct,
    term_result,
)
from app.services.audit import write_audit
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


def _wing_for_subject(db: Session, subject: Subject) -> str | None:
    sem = db.get(Semester, subject.semester_id)
    course = db.get(Course, sem.course_id) if sem else None
    return (course.wing if course and course.wing else None)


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


def _weight_total(db: Session, subject_id: str) -> float:
    rows = db.query(MarkComponent.weight_pct).filter_by(subject_id=subject_id).all()
    return round(sum(float(r[0] or 0) for r in rows), 2)


def _is_published(db: Session, institution_id: str, subject_id: str, division_id: str | None) -> bool:
    if not division_id:
        return False
    return (
        db.query(ResultPublication.id)
        .filter_by(institution_id=institution_id, subject_id=subject_id, division_id=division_id)
        .first()
        is not None
    )


def _pub_out(p: ResultPublication) -> dict:
    return {
        "id": p.id,
        "subject_id": p.subject_id,
        "division_id": p.division_id,
        "published_by": p.published_by,
        "published_at": p.published_at.isoformat() if p.published_at else None,
    }


def _student_published_subjects(db: Session, user: User) -> list[tuple[Subject, str | None]]:
    """(subject, enrollment division) pairs visible to a student: published only."""
    enrs = db.query(StudentEnrollment).filter_by(
        user_id=user.id, institution_id=user.institution_id
    ).all()
    div_by_sem = {e.semester_id: e.division_id for e in enrs}
    if not div_by_sem:
        return []
    subjects = (
        db.query(Subject).filter(Subject.semester_id.in_(div_by_sem.keys())).order_by(Subject.name).all()
    )
    return [
        (s, div_by_sem[s.semester_id])
        for s in subjects
        if _is_published(db, user.institution_id, s.id, div_by_sem[s.semester_id])
    ]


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
    reason: str | None = None  # required when editing published marks (P1)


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

    # P1 publish gate: editing a published subject needs a reason (stored in changelog).
    sem_id = sub.semester_id
    for r in body.rows:
        enr = db.query(StudentEnrollment).filter_by(
            user_id=r.user_id, semester_id=sem_id, institution_id=user.institution_id
        ).first()
        div_id = enr.division_id if enr else None
        if _is_published(db, user.institution_id, comp.subject_id, div_id) and not (body.reason or "").strip():
            raise HTTPException(400, "Editing published marks requires a reason")
    reason = (body.reason or "").strip() or None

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
                old_value=None, new_value=r.marks_obtained, changed_by=user.id, reason=reason,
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
                old_value=old, new_value=r.marks_obtained, changed_by=user.id, reason=reason,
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
# P1: result publishing gate
# ---------------------------------------------------------------------------


class PublishIn(BaseModel):
    subject_id: str
    division_id: str


@router.post("/publish", status_code=201)
def publish_result(body: PublishIn, user: User = Depends(staff_instructor), db: Session = Depends(get_db)):
    sub = _subject_scope(db, body.subject_id, user)
    _require_teacher_of_subject(db, body.subject_id, user)
    require_subject_in_scope(db, body.subject_id, user)
    sem, course = _chain(db, sub)
    div = db.get(Division, body.division_id)
    if not div or div.semester_id != sem.id:
        raise HTTPException(400, "Division does not belong to this subject's semester")
    total = _weight_total(db, sub.id)
    if abs(total - 100.0) > 0.01:
        raise HTTPException(400, f"Component weights must sum to 100 before publishing (currently {total})")
    existing = (
        db.query(ResultPublication)
        .filter_by(institution_id=course.institution_id, subject_id=sub.id, division_id=div.id)
        .first()
    )
    if existing:
        return {**_pub_out(existing), "already_published": True, "weight_total": total}
    pub = ResultPublication(
        institution_id=course.institution_id,
        subject_id=sub.id,
        division_id=div.id,
        published_by=user.id,
    )
    db.add(pub)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(ResultPublication)
            .filter_by(institution_id=course.institution_id, subject_id=sub.id, division_id=div.id)
            .first()
        )
        if existing:
            return {**_pub_out(existing), "already_published": True, "weight_total": total}
        raise
    db.refresh(pub)
    write_audit(db, user, "marks_publish", "result_publication", pub.id, {"subject_id": sub.id, "division_id": div.id})
    db.commit()
    return {**_pub_out(pub), "already_published": False, "weight_total": total}


@router.get("/publications")
def list_publications(
    subject_id: str,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    sub = _subject_scope(db, subject_id, user)
    _require_teacher_of_subject(db, subject_id, user)
    require_subject_in_scope(db, subject_id, user)
    pubs = db.query(ResultPublication).filter_by(subject_id=sub.id).order_by(ResultPublication.published_at).all()
    return {"subject_id": sub.id, "weight_total": _weight_total(db, sub.id), "publications": [_pub_out(p) for p in pubs]}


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
    wing = _wing_for_subject(db, subject)
    gf = grade_for(pct, wing)
    return {
        "subject_id": subject.id,
        "subject_name": subject.name,
        "wing": wing,
        "credits": subject.credits or 0,
        "points": gf["points"],
        "components": rows,
        "pct": pct,
        "grade": gf["grade"],
    }


@router.get("/mine")
def my_marks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have personal marks")
    subjects = [s for s, _div in _student_published_subjects(db, user)]
    views = [_own_subject_view(db, user, s) for s in subjects]
    pcts = [v["pct"] for v in views]
    overall = overall_pct(pcts)
    wing = next((v.get("wing") for v in views if v.get("wing")), None)
    return {"subjects": views, "wing": wing, "overall_pct": overall, "overall_grade": calculate_grade(overall, wing)}


@router.get("/mine/subjects")
def my_subjects(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """All enrolled subjects for the student, with published flag + view when published."""
    if user.role != "student":
        raise HTTPException(403, "Only students have subjects")
    pairs = _student_published_subjects(db, user)
    published_ids = {s.id for s, _ in pairs}
    div_by_sem = {s.semester_id: d for s, d in pairs}
    enrs = db.query(StudentEnrollment).filter_by(
        user_id=user.id, institution_id=user.institution_id
    ).all()
    sem_ids = {e.semester_id for e in enrs}
    subjects = (
        db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).order_by(Subject.name).all()
        if sem_ids else []
    )
    out = []
    for s in subjects:
        if s.id in published_ids:
            out.append({**_own_subject_view(db, user, s), "published": True})
        else:
            wing = _wing_for_subject(db, s)
            out.append({
                "subject_id": s.id, "subject_name": s.name, "wing": wing,
                "credits": s.credits or 0, "points": None, "components": [],
                "pct": None, "grade": None, "published": False,
            })
    return {"subjects": out}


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
    enr = db.query(StudentEnrollment).filter_by(
        user_id=user.id, semester_id=sem.id, institution_id=user.institution_id
    ).first()
    div_id = enr.division_id if enr else None
    subjects = [
        s for s in db.query(Subject).filter_by(semester_id=sem.id).order_by(Subject.name).all()
        if _is_published(db, user.institution_id, s.id, div_id)
    ]
    views = [_own_subject_view(db, user, s) for s in subjects]
    pcts = [v["pct"] for v in views]
    overall = overall_pct(pcts)
    wing = next((v.get("wing") for v in views if v.get("wing")), None)
    return {
        "semester_id": sem.id,
        "semester_name": sem.name,
        "wing": wing,
        "subjects": views,
        "overall_pct": overall,
        "overall_grade": calculate_grade(overall, wing),
    }


@router.get("/mine/transcript")
def my_transcript(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have a transcript")
    pairs = _student_published_subjects(db, user)
    by_sem: dict[str, list[Subject]] = {}
    for sub, _div in pairs:
        by_sem.setdefault(sub.semester_id, []).append(sub)
    terms = []
    all_inputs: list[dict] = []
    backlogs = []
    wing_out = None
    for sem_id in sorted(by_sem, key=lambda sid: (db.get(Semester, sid).course_id if db.get(Semester, sid) else "", db.get(Semester, sid).number if db.get(Semester, sid) else 0)):
        sem = db.get(Semester, sem_id)
        if not sem:
            continue
        course = db.get(Course, sem.course_id)
        wing = course.wing if course else None
        wing_out = wing_out or wing
        views = [_own_subject_view(db, user, s) for s in by_sem[sem_id]]
        inputs = [{"pct": v["pct"], "credits": v["credits"]} for v in views]
        all_inputs.extend(inputs)
        tr = term_result(inputs, wing)
        threshold = pass_mark(wing)
        for v in views:
            if v["pct"] < threshold:
                backlogs.append({
                    "subject_id": v["subject_id"], "subject_name": v["subject_name"],
                    "name": v["subject_name"], "pct": v["pct"], "credits": v["credits"],
                })
        terms.append({
            "semester_id": sem.id,
            "term_label": sem.name or f"{course.name if course else ''} Sem {sem.number}",
            "wing": wing,
            "overall_pct": tr["overall_pct"],
            "sgpa": tr["sgpa"],
            "result": tr["result"],
            "failed_subjects": [views[i]["subject_name"] for i in tr["failed"]],
            "subjects": [
                {"name": v["subject_name"], "subject_name": v["subject_name"], "subject_id": v["subject_id"],
                 "credits": v["credits"], "pct": v["pct"], "grade": v["grade"], "points": v["points"]}
                for v in views
            ],
        })
    return {
        "wing": wing_out,
        "terms": terms,
        "cgpa": cgpa(all_inputs, wing_out) if wing_out != "junior" else None,
        "backlogs": backlogs,
        "backlog_count": len(backlogs),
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
    wing = _wing_for_subject(db, sub)
    for s in students:
        s["grade"] = calculate_grade(s["pct"], wing)
    stats = subject_class_stats([s["pct"] for s in students], wing)
    pubs = db.query(ResultPublication).filter_by(subject_id=sub.id).all()
    return {
        "subject_id": sub.id,
        "subject_name": sub.name,
        "wing": wing,
        "weight_total": _weight_total(db, sub.id),
        "published": bool(pubs),
        "published_divisions": [p.division_id for p in pubs],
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


@router.get("/class/{division_id}/result-analysis")
def class_result_analysis(
    division_id: str,
    user: User = Depends(staff_instructor),
    db: Session = Depends(get_db),
):
    div = db.get(Division, division_id)
    if not div:
        raise HTTPException(404, "Division not found")
    sem = db.get(Semester, div.semester_id)
    course = db.get(Course, sem.course_id) if sem else None
    if not sem or not course or course.institution_id != user.institution_id:
        raise HTTPException(404, "Division not found")
    if user.role == "instructor":
        teaches = (
            db.query(TeacherSubject)
            .filter_by(user_id=user.id, division_id=div.id, institution_id=user.institution_id)
            .first()
        )
        if not teaches:
            raise HTTPException(403, "You do not teach this division")
    elif user.role == "hod":
        if user.department_id and course.department_id != user.department_id:
            raise HTTPException(403, "Outside your department")
    wing = course.wing
    threshold = pass_mark(wing)
    subjects = [
        s for s in db.query(Subject).filter_by(semester_id=sem.id).order_by(Subject.name).all()
        if _weight_total(db, s.id) > 0
    ]
    enrs = db.query(StudentEnrollment).filter_by(division_id=div.id, institution_id=user.institution_id).all()
    student_objs = {}
    if enrs:
        student_objs = {
            u.id: u for u in db.query(User).filter(
                User.id.in_([e.user_id for e in enrs]), User.institution_id == user.institution_id
            ).all()
        }
    rows = []
    failures: dict[str, int] = {s.id: 0 for s in subjects}
    for e in enrs:
        stu = student_objs.get(e.user_id)
        if not stu:
            continue
        pcts = []
        for s in subjects:
            comps = db.query(MarkComponent).filter_by(subject_id=s.id).all()
            comp_ids = [c.id for c in comps]
            got = {}
            if comp_ids:
                got = {m.component_id: m.marks_obtained for m in db.query(Mark).filter(
                    Mark.component_id.in_(comp_ids), Mark.user_id == stu.id
                ).all()}
            pct = subject_pct([
                {"obtained": got.get(c.id, 0), "max_marks": c.max_marks, "weight_pct": c.weight_pct}
                for c in comps
            ])
            pcts.append(pct)
            if pct < threshold:
                failures[s.id] = failures.get(s.id, 0) + 1
        overall = overall_pct(pcts)
        rows.append({
            "user_id": stu.id,
            "student_name": stu.name,
            "overall_pct": overall,
            "grade": calculate_grade(overall, wing),
            "failed": sum(1 for p in pcts if p < threshold),
        })
    total = len(rows)
    passed = sum(1 for r in rows if r["failed"] == 0)
    toppers = sorted(rows, key=lambda r: r["overall_pct"], reverse=True)[:5]
    return {
        "division_id": div.id,
        "division_name": div.name,
        "wing": wing,
        "student_count": total,
        "pass_percent": round(passed / total * 100, 2) if total else 0.0,
        "average_pct": round(sum(r["overall_pct"] for r in rows) / total, 2) if total else 0.0,
        "toppers": toppers,
        "subject_failures": [
            {"subject_id": s.id, "subject_name": s.name, "failure_count": failures.get(s.id, 0)}
            for s in subjects
        ],
        "students": rows,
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
                "reason": cl.reason,
            }
            for cl, _, comp, student in rows
        ],
    }
