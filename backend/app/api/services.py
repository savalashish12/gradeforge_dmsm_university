"""P6 admin services portal: certificate requests, approvals, issued PDFs, student documents."""
import secrets
import string
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.core.uploads import MAX_DOC_BYTES, UPLOAD_ROOT, check_size, sniff_doc_type
from app.models.models import (
    Course,
    Division,
    IssuedDocument,
    Semester,
    ServiceRequest,
    ServiceRequestEvent,
    ServiceType,
    StudentDocument,
    StudentEnrollment,
    User,
)
from app.services.audit import write_audit
from app.services.notification_service import notify, notify_many
from app.services.pdf_service import render_pdf

router = APIRouter(tags=["services"])

FINAL_STATUSES = ("rejected", "issued", "cancelled", "approved")
_CODE_ALPHABET = string.ascii_letters + string.digits


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _new_code(db: Session) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(10))
        if not db.query(IssuedDocument.id).filter_by(code=code).first():
            return code
    raise HTTPException(500, "Could not generate a unique document code")


def _student_dept_ids(db: Session, student: User) -> set[str]:
    depts = set()
    for e in db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all():
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if course and course.department_id:
            depts.add(course.department_id)
    return depts


def _hods_for_depts(db: Session, institution_id: str, dept_ids: set[str]) -> list[User]:
    if not dept_ids:
        return []
    return db.query(User).filter(
        User.role == "hod", User.institution_id == institution_id, User.department_id.in_(dept_ids)
    ).all()


def _admins(db: Session, institution_id: str) -> list[User]:
    return db.query(User).filter_by(role="admin", institution_id=institution_id).all()


def _approver_ids(db: Session, req: ServiceRequest) -> list[str]:
    if req.current_stage == "hod":
        stu = db.get(User, req.student_id)
        return [u.id for u in _hods_for_depts(db, req.institution_id, _student_dept_ids(db, stu))] if stu else []
    return [u.id for u in _admins(db, req.institution_id)]


def _event(db: Session, req: ServiceRequest, actor_id: str, action: str, remark: str | None = None) -> None:
    db.add(ServiceRequestEvent(
        institution_id=req.institution_id, request_id=req.id,
        actor_id=actor_id, action=action, remark=remark,
    ))


def _notify_student(db: Session, req: ServiceRequest, title: str, message: str) -> None:
    notify(db, req.student_id, title, message, "INFO", link="services")


def _overdue(req: ServiceRequest) -> bool:
    due = _aware(req.sla_due_at)
    return bool(due and due < _now() and req.status not in FINAL_STATUSES)


def _type_out(t: ServiceType) -> dict:
    return {
        "id": t.id, "name": t.name, "code": t.code, "requires_hod": t.requires_hod,
        "sla_days": t.sla_days, "active": t.active, "template_key": t.template_key,
    }


def _request_out(db: Session, r: ServiceRequest, include_events: bool = False) -> dict:
    stu = db.get(User, r.student_id)
    typ = db.get(ServiceType, r.type_id)
    issued_code = None
    if r.issued_document_id:
        doc = db.get(IssuedDocument, r.issued_document_id)
        issued_code = doc.code if doc else None
    out = {
        "id": r.id, "student_id": r.student_id, "student_name": stu.name if stu else None,
        "student_email": stu.email if stu else None, "roll_number": stu.roll_number if stu else None,
        "type_id": r.type_id, "type_name": typ.name if typ else None, "type_code": typ.code if typ else None,
        "purpose": r.purpose, "details": r.details, "status": r.status, "current_stage": r.current_stage,
        "sla_due_at": r.sla_due_at.isoformat() if r.sla_due_at else None,
        "overdue": _overdue(r),
        "issued_document_id": r.issued_document_id, "issued_code": issued_code,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }
    if include_events:
        evs = (
            db.query(ServiceRequestEvent).filter_by(request_id=r.id)
            .order_by(ServiceRequestEvent.created_at).all()
        )
        out["events"] = [
            {
                "id": e.id, "action": e.action, "remark": e.remark,
                "actor_id": e.actor_id,
                "actor_name": (db.get(User, e.actor_id).name if db.get(User, e.actor_id) else None),
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in evs
        ]
    return out


def _get_request(db: Session, request_id: str, institution_id: str) -> ServiceRequest:
    r = db.get(ServiceRequest, request_id)
    if not r or r.institution_id != institution_id:
        raise HTTPException(404, "Request not found")
    return r


def _check_request_access(db: Session, r: ServiceRequest, user: User) -> None:
    if user.role == "admin":
        return
    if user.role == "student" and r.student_id == user.id:
        return
    if user.role == "hod" and user.department_id:
        stu = db.get(User, r.student_id)
        if stu and user.department_id in _student_dept_ids(db, stu):
            return
    raise HTTPException(403, "Not authorized for this request")


def _maybe_remind(db: Session, r: ServiceRequest, actor: User) -> None:
    due = _aware(r.sla_due_at)
    if not due or r.status in FINAL_STATUSES:
        return
    delta = due - _now()
    if delta.total_seconds() < 0 or delta > timedelta(days=1):
        return
    exists = (
        db.query(ServiceRequestEvent.id)
        .filter_by(request_id=r.id, action="sla_reminder").first()
    )
    if exists:
        return
    if _approver_ids(db, r):
        _event(db, r, actor.id, "sla_reminder", "SLA breach within 1 day")
        notify_many(db, _approver_ids(db, r), "SLA reminder: service request",
                    "A service request is due within 1 day.", "INFO", link="services")
        db.commit()


class TypeIn(BaseModel):
    name: str
    code: str
    requires_hod: bool = True
    sla_days: int = 3
    active: bool = True
    template_key: str | None = None


@router.get("/services/types")
def list_types(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(ServiceType).filter_by(institution_id=user.institution_id)
    if user.role != "admin":
        q = q.filter_by(active=True)
    return [_type_out(t) for t in q.order_by(ServiceType.name).all()]


@router.post("/services/types", status_code=201)
def create_type(body: TypeIn, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    if db.query(ServiceType).filter_by(institution_id=user.institution_id, code=body.code).first():
        raise HTTPException(409, "A type with this code already exists")
    t = ServiceType(institution_id=user.institution_id, **body.model_dump())
    db.add(t); db.commit(); db.refresh(t)
    return _type_out(t)


class TypePatchIn(BaseModel):
    name: str | None = None
    requires_hod: bool | None = None
    sla_days: int | None = None
    active: bool | None = None
    template_key: str | None = None


@router.patch("/services/types/{type_id}")
def update_type(type_id: str, body: TypePatchIn, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    t = db.get(ServiceType, type_id)
    if not t or t.institution_id != user.institution_id:
        raise HTTPException(404, "Service type not found")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(t, k, v)
    db.commit(); db.refresh(t)
    return _type_out(t)


class RequestIn(BaseModel):
    type_id: str
    purpose: str
    details: dict | None = None


@router.post("/services/requests", status_code=201)
def create_request(body: RequestIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students can submit service requests")
    typ = db.get(ServiceType, body.type_id)
    if not typ or typ.institution_id != user.institution_id or not typ.active:
        raise HTTPException(404, "Service type not found")
    if not (body.purpose or "").strip():
        raise HTTPException(400, "Purpose is required")
    stage = "admin"
    if typ.requires_hod:
        stage = "hod" if _hods_for_depts(db, user.institution_id, _student_dept_ids(db, user)) else "admin"
    req = ServiceRequest(
        institution_id=user.institution_id, student_id=user.id, type_id=typ.id,
        purpose=body.purpose.strip(), details=body.details, status="submitted",
        current_stage=stage, sla_due_at=_now() + timedelta(days=max(0, typ.sla_days)),
    )
    db.add(req); db.flush()
    _event(db, req, user.id, "submitted", f"Stage 1 approver: {stage}")
    db.commit(); db.refresh(req)
    approvers = _approver_ids(db, req)
    if approvers:
        notify_many(db, approvers, f"New service request: {typ.name}",
                    "A student request is waiting for your review.", "INFO", link="services")
        db.commit()
    return _request_out(db, req, include_events=True)


@router.get("/services/queue")
def approvals_queue(user: User = Depends(require_roles("hod", "admin")), db: Session = Depends(get_db)):
    rows = (
        db.query(ServiceRequest)
        .filter_by(institution_id=user.institution_id, current_stage=("hod" if user.role == "hod" else "admin"))
        .filter(ServiceRequest.status.in_(["submitted", "in_review"]))
        .order_by(ServiceRequest.sla_due_at)
        .all()
    )
    if user.role == "hod":
        rows = [
            r for r in rows
            if (stu := db.get(User, r.student_id)) is not None
            and user.department_id in _student_dept_ids(db, stu)
        ]
    for r in rows:
        _maybe_remind(db, r, user)
    return [_request_out(db, r) for r in rows]


@router.get("/services/requests")
def list_requests(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "student":
        rows = (
            db.query(ServiceRequest)
            .filter_by(institution_id=user.institution_id, student_id=user.id)
            .order_by(ServiceRequest.created_at.desc()).all()
        )
    elif user.role == "admin":
        rows = (
            db.query(ServiceRequest).filter_by(institution_id=user.institution_id)
            .order_by(ServiceRequest.created_at.desc()).all()
        )
    elif user.role == "hod":
        rows = [
            r for r in db.query(ServiceRequest).filter_by(institution_id=user.institution_id)
            .order_by(ServiceRequest.created_at.desc()).all()
            if (stu := db.get(User, r.student_id)) is not None
            and user.department_id in _student_dept_ids(db, stu)
        ]
    else:
        raise HTTPException(403, "Not authorized")
    return [_request_out(db, r) for r in rows]


@router.get("/services/requests/{request_id}")
def get_request(request_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = _get_request(db, request_id, user.institution_id)
    _check_request_access(db, r, user)
    return _request_out(db, r, include_events=True)


class ReviewIn(BaseModel):
    action: str
    remark: str | None = None


def _issue_pdf(db: Session, req: ServiceRequest, user: User) -> IssuedDocument:
    from app.api.submissions import UPLOAD_ROOT

    stu = db.get(User, req.student_id)
    typ = db.get(ServiceType, req.type_id)
    programme = None
    for e in db.query(StudentEnrollment).filter_by(user_id=stu.id).all():
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if course:
            programme = course.name
            break
    code = _new_code(db)
    valid_until = _now() + timedelta(days=90)
    pdf = render_pdf(
        typ.name if typ else "Certificate",
        [
            {"heading": "Student details", "lines": [
                f"Name: {stu.name if stu else '-'}",
                f"PRN / Roll no: {stu.roll_number or '-' if stu else '-'}",
                f"Programme: {programme or '-'}",
            ]},
            {"heading": "Purpose", "lines": [req.purpose]},
            {"heading": "Validity", "lines": [
                f"Issued: {_now().strftime('%d %B %Y')}",
                f"Valid until: {valid_until.strftime('%d %B %Y')}",
            ]},
            {"heading": "Issued by", "lines": [
                "Signature: ___________________________",
                "Admin Office, DMSM University",
                "This is to certify that the above details are correct as per university records.",
            ]},
        ],
        code,
        settings.PUBLIC_BASE_URL,
    )
    dest_dir = UPLOAD_ROOT / "services"
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{req.id}.pdf"
    dest.write_bytes(pdf)
    doc = IssuedDocument(
        institution_id=req.institution_id, code=code,
        doc_type=(typ.code if typ else "certificate"),
        student_id=req.student_id, issued_by=user.id, valid_until=valid_until,
        meta={"request_id": req.id, "programme": programme, "file_path": str(dest)},
    )
    db.add(doc); db.flush()
    req.issued_document_id = doc.id
    return doc


@router.patch("/services/requests/{request_id}/review")
def review_request(
    request_id: str,
    body: ReviewIn,
    user: User = Depends(require_roles("hod", "admin")),
    db: Session = Depends(get_db),
):
    r = _get_request(db, request_id, user.institution_id)
    if r.status in FINAL_STATUSES or r.current_stage == "done":
        raise HTTPException(409, "Request has already been decided")
    if body.action not in ("approve", "reject"):
        raise HTTPException(400, "action must be approve or reject")
    if body.action == "reject" and not (body.remark or "").strip():
        raise HTTPException(400, "A remark is required to reject a request")

    stu = db.get(User, r.student_id)
    if r.current_stage == "hod":
        if user.role != "hod" or user.department_id not in _student_dept_ids(db, stu):
            raise HTTPException(403, "Only the HOD of this student's department can review at this stage")
    elif r.current_stage == "admin":
        if user.role != "admin":
            raise HTTPException(403, "Only the admin office can review at this stage")
    else:
        raise HTTPException(409, "Request is not awaiting review")

    remark = (body.remark or "").strip() or None
    typ = db.get(ServiceType, r.type_id)
    if body.action == "reject":
        r.status = "rejected"
        r.current_stage = "done"
        _event(db, r, user.id, "rejected", remark)
        write_audit(db, user, "service_reject", "service_request", r.id, {"type": typ.code if typ else None})
        db.commit()
        _notify_student(db, r, f"Request rejected: {typ.name if typ else 'request'}", remark or "Rejected")
        db.commit()
        return _request_out(db, r, include_events=True)

    if r.current_stage == "hod":
        r.status = "in_review"
        r.current_stage = "admin"
        _event(db, r, user.id, "approved", remark)
        write_audit(db, user, "service_approve_hod", "service_request", r.id, {"type": typ.code if typ else None})
        db.commit()
        _notify_student(db, r, f"Request approved by HOD: {typ.name if typ else 'request'}", "Forwarded to the admin office.")
        admins = [u.id for u in _admins(db, r.institution_id)]
        if admins:
            notify_many(db, admins, f"Service request awaiting approval: {typ.name if typ else 'request'}",
                        "HOD approval complete. Please review.", "INFO", link="services")
            db.commit()
        return _request_out(db, r, include_events=True)

    _issue_pdf(db, r, user)
    r.status = "issued"
    r.current_stage = "done"
    _event(db, r, user.id, "issued", remark)
    write_audit(db, user, "service_issue", "service_request", r.id, {"type": typ.code if typ else None, "issued_document_id": r.issued_document_id})
    db.commit()
    _notify_student(db, r, f"Certificate issued: {typ.name if typ else 'request'}", "Your document is ready to download.")
    db.commit()
    return _request_out(db, r, include_events=True)


@router.post("/services/requests/{request_id}/cancel")
def cancel_request(request_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = _get_request(db, request_id, user.institution_id)
    if user.role != "student" or r.student_id != user.id:
        raise HTTPException(403, "Only the requesting student can cancel")
    if r.status != "submitted":
        raise HTTPException(409, "Request can only be cancelled before review begins")
    approvers = _approver_ids(db, r)
    r.status = "cancelled"
    r.current_stage = "done"
    _event(db, r, user.id, "cancelled", None)
    db.commit()
    if approvers:
        notify_many(db, approvers, "Service request cancelled", "A student cancelled their request.", "INFO", link="services")
        db.commit()
    return _request_out(db, r, include_events=True)


@router.get("/services/requests/{request_id}/download")
def download_request(request_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = _get_request(db, request_id, user.institution_id)
    _check_request_access(db, r, user)
    if not r.issued_document_id:
        raise HTTPException(404, "PDF not issued yet")
    doc = db.get(IssuedDocument, r.issued_document_id)
    path = (doc.meta or {}).get("file_path") if doc else None
    from pathlib import Path

    if not path or not Path(path).exists():
        raise HTTPException(404, "Issued PDF file not found")
    data = Path(path).read_bytes()
    return Response(
        content=data, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="service-request-{r.id}.pdf"'},
    )


def _doc_out(db: Session, d: StudentDocument) -> dict:
    stu = db.get(User, d.student_id)
    return {
        "id": d.id, "student_id": d.student_id, "student_name": stu.name if stu else None,
        "doc_type": d.doc_type, "status": d.status, "remark": d.remark,
        "verified_by": d.verified_by,
        "verified_at": d.verified_at.isoformat() if d.verified_at else None,
        "created_at": d.created_at.isoformat() if d.created_at else None,
    }


def _doc_magic_ok(data: bytes) -> str | None:
    return sniff_doc_type(data)


@router.post("/services/documents", status_code=201)
async def upload_student_document(
    doc_type: str = Form("other"),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role != "student":
        raise HTTPException(403, "Only students can upload documents")
    if doc_type not in ("id_proof", "marksheet", "caste", "other"):
        raise HTTPException(400, "Invalid doc_type")
    data = await file.read()
    check_size(data, MAX_DOC_BYTES, "Document must be 5 MB or smaller")
    ext = _doc_magic_ok(data)
    if not ext:
        raise HTTPException(400, "Only PDF, JPG or PNG documents are allowed")

    dest_dir = UPLOAD_ROOT / "student-documents" / user.id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{uuid.uuid4().hex}.{ext}"
    dest.write_bytes(data)
    doc = StudentDocument(
        institution_id=user.institution_id, student_id=user.id,
        doc_type=doc_type, file_path=str(dest), status="uploaded",
    )
    db.add(doc); db.commit(); db.refresh(doc)
    return _doc_out(db, doc)


@router.get("/services/documents/mine")
def my_documents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have documents")
    rows = (
        db.query(StudentDocument)
        .filter_by(institution_id=user.institution_id, student_id=user.id)
        .order_by(StudentDocument.created_at.desc()).all()
    )
    return [_doc_out(db, d) for d in rows]


@router.get("/services/documents")
def documents_queue(user: User = Depends(require_roles("hod", "admin")), db: Session = Depends(get_db)):
    rows = (
        db.query(StudentDocument).filter_by(institution_id=user.institution_id)
        .order_by(StudentDocument.created_at.desc()).all()
    )
    if user.role == "hod":
        rows = [
            d for d in rows
            if (stu := db.get(User, d.student_id)) is not None
            and user.department_id in _student_dept_ids(db, stu)
        ]
    return [_doc_out(db, d) for d in rows]


class DocVerifyIn(BaseModel):
    action: str
    remark: str | None = None


@router.patch("/documents/{document_id}/verify")
def verify_student_document(
    document_id: str,
    body: DocVerifyIn,
    user: User = Depends(require_roles("hod", "admin")),
    db: Session = Depends(get_db),
):
    doc = db.get(StudentDocument, document_id)
    if not doc or doc.institution_id != user.institution_id:
        raise HTTPException(404, "Document not found")
    if user.role == "hod":
        stu = db.get(User, doc.student_id)
        if not stu or user.department_id not in _student_dept_ids(db, stu):
            raise HTTPException(403, "Student is outside your department")
    if body.action not in ("verify", "reject"):
        raise HTTPException(400, "action must be verify or reject")
    if body.action == "reject" and not (body.remark or "").strip():
        raise HTTPException(400, "A remark is required to reject a document")
    doc.status = "verified" if body.action == "verify" else "rejected"
    doc.remark = (body.remark or "").strip() or None
    doc.verified_by = user.id
    doc.verified_at = _now()
    db.commit()
    notify(db, doc.student_id, f"Document {doc.status}: {doc.doc_type}",
           doc.remark or "", "INFO", link="services")
    db.commit()
    db.refresh(doc)
    return _doc_out(db, doc)
