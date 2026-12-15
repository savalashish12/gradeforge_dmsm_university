"""P3: progress-report PDF downloads + public document verification.

Every download issues an `issued_documents` row whose code is printed on the
PDF (with QR) so anyone can check validity at /public/verify/{code}.
"""
import secrets
import string
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.models.models import (
    AttendanceRecord,
    AttendanceSession,
    Course,
    Division,
    Evaluation,
    IssuedDocument,
    Department,
    Institution,
    Semester,
    StudentEnrollment,
    Subject,
    Submission,
    TeacherSubject,
    User,
)
from app.services.audit import write_audit
from app.services.pdf_service import render_pdf

router = APIRouter(tags=["reports"])

_CODE_ALPHABET = string.ascii_letters + string.digits
_verify_hits: dict[str, list[float]] = {}


def _new_code(db: Session) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(10))
        if not db.query(IssuedDocument.id).filter_by(code=code).first():
            return code
    raise HTTPException(500, "Could not generate a unique document code")


def _masked_name(name: str) -> str:
    parts = (name or "").split()
    if not parts:
        return ""
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[-1][0]}."


def _rate_limit(key: str, limit: int = 60) -> None:
    now = time.time()
    hits = [t for t in _verify_hits.get(key, []) if now - t < 60]
    if len(hits) >= limit:
        raise HTTPException(429, "Too many requests, try again shortly")
    hits.append(now)
    _verify_hits[key] = hits


def _authorize(db: Session, student: User, user: User) -> None:
    if user.role == "admin":
        return
    if user.role == "student" and user.id == student.id:
        return
    enrs = db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all()
    div_ids = [e.division_id for e in enrs if e.division_id]
    if user.role == "instructor":
        taught = (
            db.query(TeacherSubject)
            .filter(TeacherSubject.user_id == user.id, TeacherSubject.division_id.in_(div_ids))
            .first()
            if div_ids else None
        )
        if taught:
            return
        raise HTTPException(403, "You do not teach this student")
    if user.role == "hod":
        if not user.department_id:
            raise HTTPException(403, "HOD has no department assigned")
        for e in enrs:
            sem = db.get(Semester, e.semester_id)
            course = db.get(Course, sem.course_id) if sem else None
            if course and course.department_id == user.department_id:
                return
        raise HTTPException(403, "Student is outside your department")
    raise HTTPException(403, "Not authorized for this report")


def _published_views(db: Session, student: User, enrollment: StudentEnrollment):
    from app.api.marks import _is_published, _own_subject_view

    subjects = (
        db.query(Subject).filter_by(semester_id=enrollment.semester_id).order_by(Subject.name).all()
    )
    return [
        _own_subject_view(db, student, s)
        for s in subjects
        if _is_published(db, student.institution_id, s.id, enrollment.division_id)
    ]


def _all_published_inputs(db: Session, student: User) -> list[dict]:
    enrs = db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all()
    inputs = []
    for e in enrs:
        for v in _published_views(db, student, e):
            inputs.append({"pct": v["pct"], "credits": v["credits"], "wing": v["wing"]})
    return inputs


@router.get("/reports/student/{student_id}/progress.pdf")
def progress_report(
    student_id: str,
    term_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.api.performance import _student_inputs
    from app.services.marks_engine import calculate_grade, cgpa, term_result

    student = db.get(User, student_id)
    if not student or student.institution_id != user.institution_id:
        raise HTTPException(404, "Student not found")
    if student.role != "student":
        raise HTTPException(404, "Student not found")
    _authorize(db, student, user)

    enrs = db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all()
    if not enrs:
        raise HTTPException(404, "Student has no enrollments")
    if term_id:
        enr = next((e for e in enrs if e.semester_id == term_id), None)
        if not enr:
            raise HTTPException(404, "Enrollment term not found")
    else:
        def _sem_number(e):
            sem = db.get(Semester, e.semester_id)
            return sem.number if sem else 0
        enr = max(enrs, key=_sem_number)

    sem = db.get(Semester, enr.semester_id)
    course = db.get(Course, sem.course_id) if sem else None
    div = db.get(Division, enr.division_id) if enr.division_id else None
    wing = course.wing if course else None
    views = _published_views(db, student, enr)

    mark_rows = [["Subject", "Components", "Percentage", "Grade"]]
    for v in views:
        comp_text = "; ".join(
            f"{c['component_name']}: {c['obtained'] if c['obtained'] is not None else '-'}/{c['max_marks']}"
            for c in v["components"]
        ) or "-"
        mark_rows.append([v["subject_name"], comp_text, f"{v['pct']}%", v["grade"]])

    inputs = [{"pct": v["pct"], "credits": v["credits"]} for v in views]
    tr = term_result(inputs, wing)
    result_lines = []
    if wing == "junior":
        result_lines.append(f"Overall percentage: {tr['overall_pct']}%")
        result_lines.append(f"Class: {calculate_grade(tr['overall_pct'], wing)}")
    else:
        result_lines.append(f"SGPA: {tr['sgpa']}")
        all_inputs = _all_published_inputs(db, student)
        result_lines.append(f"CGPA: {cgpa(all_inputs, wing)}")
    result_lines.append(f"Term result: {tr['result']}")
    if tr["failed"]:
        failed_names = ", ".join(views[i]["subject_name"] for i in tr["failed"])
        result_lines.append(f"Backlog subjects: {failed_names}")

    att_lines = []
    for v in views:
        sessions = db.query(AttendanceSession).filter_by(
            subject_id=v["subject_id"], division_id=enr.division_id,
            session_type="ENTRY", institution_id=student.institution_id,
        ).all()
        total = len(sessions)
        present = 0
        if sessions:
            present = (
                db.query(AttendanceRecord)
                .filter(
                    AttendanceRecord.user_id == student.id,
                    AttendanceRecord.session_id.in_([s.id for s in sessions]),
                    AttendanceRecord.status == "PRESENT",
                ).count()
            )
        pct = round(present / total * 100, 1) if total else None
        flag = " (below 75%)" if pct is not None and pct < 75 else ""
        att_lines.append(f"{v['subject_name']}: {pct if pct is not None else '-'}%{flag} ({present}/{total})")
    if not att_lines:
        att_lines = ["No published subjects in this term."]

    perf = _student_inputs(db, student)
    composite_lines = [
        f"Composite score: {perf['composite']}% ({perf['classification']})",
        f"Attendance {perf['attendance_pct']}% · Marks {perf['marks_pct']}% · Assignments {perf['assignments_pct']}% · AI eval {perf['eval_pct']}%",
    ]
    if perf["flags"]:
        composite_lines.append("Flags: " + ", ".join(str(f).replace("_", " ") for f in perf["flags"]))

    eval_rows = (
        db.query(Evaluation)
        .join(Submission, Submission.id == Evaluation.submission_id)
        .filter(Submission.user_id == student.id, Evaluation.final_score.isnot(None))
        .all()
    )
    avg = round(sum(e.final_score for e in eval_rows) / len(eval_rows), 1) if eval_rows else None
    eval_lines = [
        f"Assignments evaluated: {len(eval_rows)}",
        f"Average AI score: {avg if avg is not None else '-'}",
    ]

    code = _new_code(db)
    doc = IssuedDocument(
        institution_id=student.institution_id,
        code=code,
        doc_type="progress_report",
        student_id=student.id,
        issued_by=user.id,
        meta={
            "term_id": sem.id if sem else None,
            "wing": wing,
            "programme": course.name if course else None,
        },
    )
    db.add(doc)
    db.flush()
    pdf = render_pdf(
        "Progress Report",
        [
            {"heading": "Student details", "lines": [
                f"Name: {student.name}",
                f"PRN / Roll no: {student.roll_number or '-'}",
                f"Programme: {course.name if course else '-'} ({wing or '-'})",
                f"Division: {div.name if div else '-'}",
                f"Term: {sem.name if sem else '-'}",
            ]},
            {"heading": "Marks (published subjects)", "table": mark_rows},
            {"heading": "Result", "lines": result_lines},
            {"heading": "Attendance by subject", "lines": att_lines},
            {"heading": "Composite score", "lines": composite_lines},
            {"heading": "AI evaluation summary", "lines": eval_lines},
            {"heading": "", "lines": ["Not an official marksheet. Verify authenticity using the QR code / verification code below."]},
        ],
        code,
        settings.PUBLIC_BASE_URL,
    )
    db.commit()
    return Response(
        content=pdf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="progress-report-{student.roll_number or student.id[:8]}.pdf"'},
    )


@router.get("/public/verify/{code}")
def verify_document(code: str, request: Request, db: Session = Depends(get_db)):
    _rate_limit(request.client.host if request.client else "unknown")
    doc = db.query(IssuedDocument).filter_by(code=code).first()
    if not doc:
        return {"status": "not_found", "code": code}
    student = db.get(User, doc.student_id)
    meta = doc.meta or {}
    now = datetime.now(timezone.utc)
    if doc.revoked_at:
        status = "revoked"
    elif doc.valid_until and doc.valid_until < now:
        status = "expired"
    else:
        status = "valid"
    return {
        "status": status,
        "code": doc.code,
        "doc_type": doc.doc_type,
        "issued_at": doc.issued_at.isoformat() if doc.issued_at else None,
        "valid_until": doc.valid_until.isoformat() if doc.valid_until else None,
        "programme": meta.get("programme"),
        "student_name_masked": _masked_name(student.name if student else ""),
    }


@router.post("/issued-documents/{code}/revoke")
def revoke_document(
    code: str,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    doc = db.query(IssuedDocument).filter_by(code=code).first()
    if not doc or doc.institution_id != user.institution_id:
        raise HTTPException(404, "Document not found")
    if not doc.revoked_at:
        doc.revoked_at = datetime.now(timezone.utc)
        write_audit(db, user, "document_revoke", "issued_document", doc.id, {"code": doc.code})
        db.commit()
    return {"ok": True, "code": doc.code, "revoked": True,
            "revoked_at": doc.revoked_at.isoformat() if doc.revoked_at else None}


@router.get("/public/catalog")
def public_catalog(db: Session = Depends(get_db)):
    """Public (no auth): university, departments and programmes with wings."""
    inst = db.query(Institution).filter_by(name="DMSM University").first() or db.query(Institution).order_by(Institution.created_at).first()
    if not inst:
        return {"university": {"name": "DMSM University"}, "departments": [], "programmes": []}
    departments = db.query(Department).filter_by(institution_id=inst.id).order_by(Department.name).all()
    courses = db.query(Course).filter_by(institution_id=inst.id).order_by(Course.name).all()
    # UI-1 (Academics): per-programme subject counts for the public cards.
    from sqlalchemy import func

    counts = {
        cid: n
        for cid, n in db.query(Semester.course_id, func.count(Subject.id))
        .join(Subject, Subject.semester_id == Semester.id)
        .filter(Semester.course_id.in_([c.id for c in courses]))
        .group_by(Semester.course_id)
        .all()
    } if courses else {}
    return {
        "university": {"name": inst.name},
        "departments": [{"id": d.id, "name": d.name, "code": d.code} for d in departments],
        "programmes": [
            {"id": c.id, "name": c.name, "code": c.code, "wing": c.wing,
             "term_type": c.term_type, "department_id": c.department_id,
             "duration_years": c.duration_years, "subject_count": counts.get(c.id, 0)}
            for c in courses
        ],
    }
