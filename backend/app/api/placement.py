"""P5 placement portal: companies/drives (officer), applications, student self-service."""
import csv
import io
import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.core.uploads import MAX_DOC_BYTES, UPLOAD_ROOT, check_size
from app.models.models import (
    Company,
    Course,
    DriveApplication,
    Placement,
    PlacementDrive,
    PlacementProfile,
    Semester,
    StudentEnrollment,
    User,
)
from app.services.notification_service import notify, notify_many
from app.services.placement import eligibility, student_context

router = APIRouter(prefix="/placement", tags=["placement"])

officer = require_roles("tp_officer", "admin")
officer_read = require_roles("tp_officer", "admin", "hod")
DRIVE_STATUSES = ("draft", "open", "closed", "completed")
APPLICATION_STATUSES = ("applied", "shortlisted", "rejected", "interviewed", "selected", "offer_accepted", "withdrawn")


def _company_out(c: Company) -> dict:
    return {
        "id": c.id, "name": c.name, "website": c.website, "sector": c.sector,
        "contact_name": c.contact_name, "contact_email": c.contact_email, "notes": c.notes,
    }


def _drive_out(db: Session, d: PlacementDrive) -> dict:
    company = db.get(Company, d.company_id)
    return {
        "id": d.id, "company_id": d.company_id, "company_name": company.name if company else None,
        "title": d.title, "job_role": d.job_role, "location": d.location,
        "package_min_lpa": d.package_min_lpa, "package_max_lpa": d.package_max_lpa,
        "description": d.description,
        "drive_date": d.drive_date.isoformat() if d.drive_date else None,
        "apply_deadline": d.apply_deadline.isoformat() if d.apply_deadline else None,
        "status": d.status, "criteria": d.criteria or {},
    }


def _app_out(db: Session, a: DriveApplication) -> dict:
    stu = db.get(User, a.student_id)
    drive = db.get(PlacementDrive, a.drive_id)
    return {
        "id": a.id, "drive_id": a.drive_id, "drive_title": drive.title if drive else None,
        "student_id": a.student_id, "student_name": stu.name if stu else None,
        "student_email": stu.email if stu else None, "roll_number": stu.roll_number if stu else None,
        "status": a.status, "remarks": a.remarks,
        "created_at": a.created_at.isoformat() if a.created_at else None,
        "updated_at": a.updated_at.isoformat() if a.updated_at else None,
    }


def _get_company(db: Session, company_id: str, institution_id: str) -> Company:
    c = db.get(Company, company_id)
    if not c or c.institution_id != institution_id:
        raise HTTPException(404, "Company not found")
    return c


def _get_drive(db: Session, drive_id: str, institution_id: str) -> PlacementDrive:
    d = db.get(PlacementDrive, drive_id)
    if not d or d.institution_id != institution_id:
        raise HTTPException(404, "Drive not found")
    return d


def _notify_eligible(db: Session, drive: PlacementDrive) -> None:
    students = db.query(User).filter_by(role="student", institution_id=drive.institution_id).all()
    ids = [s.id for s in students if eligibility(db, s, drive)["eligible"]]
    if ids:
        notify_many(
            db, ids, f"New placement drive: {drive.title}",
            "You are eligible for this drive. Open your placement portal to apply.",
            "INFO", link="placement",
        )
        db.commit()


class CompanyIn(BaseModel):
    name: str
    website: str | None = None
    sector: str | None = None
    contact_name: str | None = None
    contact_email: str | None = None
    notes: str | None = None


@router.post("/companies", status_code=201)
def create_company(body: CompanyIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    c = Company(institution_id=user.institution_id, **body.model_dump())
    db.add(c); db.commit(); db.refresh(c)
    return _company_out(c)


@router.get("/companies")
def list_companies(user: User = Depends(officer_read), db: Session = Depends(get_db)):
    rows = db.query(Company).filter_by(institution_id=user.institution_id).order_by(Company.name).all()
    return [_company_out(c) for c in rows]


@router.patch("/companies/{company_id}")
def update_company(company_id: str, body: CompanyIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    c = _get_company(db, company_id, user.institution_id)
    for k, v in body.model_dump().items():
        setattr(c, k, v)
    db.commit(); db.refresh(c)
    return _company_out(c)


class DriveIn(BaseModel):
    company_id: str
    title: str
    job_role: str | None = None
    location: str | None = None
    package_min_lpa: float | None = None
    package_max_lpa: float | None = None
    description: str | None = None
    drive_date: date | None = None
    apply_deadline: date | None = None
    status: str = "draft"
    criteria: dict | None = None


@router.post("/drives", status_code=201)
def create_drive(body: DriveIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    _get_company(db, body.company_id, user.institution_id)
    if body.status not in DRIVE_STATUSES:
        raise HTTPException(400, "Invalid drive status")
    d = PlacementDrive(institution_id=user.institution_id, **body.model_dump())
    db.add(d); db.commit(); db.refresh(d)
    if d.status == "open":
        _notify_eligible(db, d)
    return _drive_out(db, d)


@router.get("/drives/open")
def open_drives(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students can list open drives this way")
    rows = (
        db.query(PlacementDrive)
        .filter_by(institution_id=user.institution_id, status="open")
        .order_by(PlacementDrive.apply_deadline)
        .all()
    )
    out = []
    for d in rows:
        el = eligibility(db, user, d)
        out.append({**_drive_out(db, d), "eligible": el["eligible"], "reasons": el["reasons"]})
    return out


@router.get("/drives")
def list_drives(user: User = Depends(officer_read), db: Session = Depends(get_db)):
    rows = db.query(PlacementDrive).filter_by(institution_id=user.institution_id).order_by(PlacementDrive.drive_date.desc()).all()
    return [_drive_out(db, d) for d in rows]


@router.get("/drives/{drive_id}")
def get_drive(drive_id: str, user: User = Depends(officer_read), db: Session = Depends(get_db)):
    return _drive_out(db, _get_drive(db, drive_id, user.institution_id))


@router.patch("/drives/{drive_id}")
def update_drive(drive_id: str, body: DriveIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    d = _get_drive(db, drive_id, user.institution_id)
    _get_company(db, body.company_id, user.institution_id)
    if body.status not in DRIVE_STATUSES:
        raise HTTPException(400, "Invalid drive status")
    was_open = d.status == "open"
    for k, v in body.model_dump().items():
        setattr(d, k, v)
    db.commit(); db.refresh(d)
    if d.status == "open" and not was_open:
        _notify_eligible(db, d)
    return _drive_out(db, d)


@router.get("/drives/{drive_id}/eligible")
def drive_eligible(drive_id: str, user: User = Depends(officer), db: Session = Depends(get_db)):
    d = _get_drive(db, drive_id, user.institution_id)
    students = db.query(User).filter_by(role="student", institution_id=user.institution_id).all()
    eligible, ineligible = [], []
    for stu in students:
        el = eligibility(db, stu, d)
        row = {
            "student_id": stu.id, "student_name": stu.name, "email": stu.email,
            "roll_number": stu.roll_number, "cgpa": el["cgpa"],
            "backlog_count": el["backlog_count"], "attendance_pct": el["attendance_pct"],
            "course_name": el["course_name"], "reasons": el["reasons"],
        }
        (eligible if el["eligible"] else ineligible).append(row)
    return {"drive_id": d.id, "eligible": eligible, "ineligible": ineligible}


class ProfileIn(BaseModel):
    skills: str | None = None
    linkedin_url: str | None = None
    preferred_roles: str | None = None
    status: str | None = None


def _profile_out(p: PlacementProfile | None, student_id: str) -> dict:
    if p is None:
        return {"student_id": student_id, "resume_path": None, "skills": None,
                "linkedin_url": None, "preferred_roles": None, "status": "not_registered", "registered_at": None}
    return {
        "student_id": p.student_id, "resume_path": p.resume_path, "skills": p.skills,
        "linkedin_url": p.linkedin_url, "preferred_roles": p.preferred_roles,
        "status": p.status, "registered_at": p.registered_at.isoformat() if p.registered_at else None,
    }


def _get_or_create_profile(db: Session, student: User) -> PlacementProfile:
    p = db.query(PlacementProfile).filter_by(student_id=student.id).first()
    if not p:
        p = PlacementProfile(institution_id=student.institution_id, student_id=student.id)
        db.add(p); db.flush()
    return p


@router.get("/profile")
def my_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have placement profiles")
    return _profile_out(db.query(PlacementProfile).filter_by(student_id=user.id).first(), user.id)


@router.put("/profile")
def update_profile(body: ProfileIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have placement profiles")
    if body.status is not None and body.status not in ("not_registered", "registered", "opted_out"):
        raise HTTPException(400, "Invalid profile status (placed is set by the placement office)")
    p = _get_or_create_profile(db, user)
    if body.skills is not None:
        p.skills = body.skills
    if body.linkedin_url is not None:
        p.linkedin_url = body.linkedin_url
    if body.preferred_roles is not None:
        p.preferred_roles = body.preferred_roles
    if body.status is not None:
        p.status = body.status
        if body.status == "registered" and not p.registered_at:
            p.registered_at = datetime.now(timezone.utc)
    db.commit(); db.refresh(p)
    return _profile_out(p, user.id)


@router.post("/profile/resume")
async def upload_resume(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students can upload a resume")
    data = await file.read()
    check_size(data, MAX_DOC_BYTES, "Resume must be 5 MB or smaller")
    if not data.startswith(b"%PDF"):
        raise HTTPException(400, "Resume must be a PDF file")

    dest_dir = UPLOAD_ROOT / "placement" / user.id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{uuid.uuid4().hex}.pdf"
    dest.write_bytes(data)
    p = _get_or_create_profile(db, user)
    p.resume_path = str(dest)
    if p.status == "not_registered":
        p.status = "registered"
        p.registered_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "resume_path": str(dest)}


@router.post("/drives/{drive_id}/apply", status_code=201)
def apply_drive(drive_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students can apply")
    d = _get_drive(db, drive_id, user.institution_id)
    if d.status != "open":
        raise HTTPException(400, "Drive is not open for applications")
    if d.apply_deadline and date.today() > d.apply_deadline:
        raise HTTPException(400, "Application deadline has passed")
    el = eligibility(db, user, d)
    if not el["eligible"]:
        raise HTTPException(400, "Not eligible: " + "; ".join(el["reasons"]))
    existing = db.query(DriveApplication).filter_by(drive_id=d.id, student_id=user.id).first()
    if existing:
        raise HTTPException(409, "You have already applied to this drive")
    app_row = DriveApplication(institution_id=user.institution_id, drive_id=d.id, student_id=user.id, status="applied")
    db.add(app_row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "You have already applied to this drive")
    db.refresh(app_row)
    p = _get_or_create_profile(db, user)
    if p.status == "not_registered":
        p.status = "registered"
        p.registered_at = datetime.now(timezone.utc)
        db.commit()
    return _app_out(db, app_row)


@router.get("/my-applications")
def my_applications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "student":
        raise HTTPException(403, "Only students have applications")
    rows = (
        db.query(DriveApplication)
        .filter_by(student_id=user.id, institution_id=user.institution_id)
        .order_by(DriveApplication.created_at.desc()).all()
    )
    return [_app_out(db, a) for a in rows]


class BulkIn(BaseModel):
    application_ids: list[str]
    status: str
    remarks: str | None = None


def _set_application_status(db: Session, app_row: DriveApplication, status: str, by_user_id: str, remarks: str | None = None) -> dict:
    app_row.status = status
    app_row.updated_by = by_user_id
    if remarks is not None:
        app_row.remarks = remarks
    db.commit(); db.refresh(app_row)
    drive = db.get(PlacementDrive, app_row.drive_id)
    notify(db, app_row.student_id, f"Application update: {drive.title if drive else 'drive'}",
           f"Your application status is now {status}.", "INFO", link="placement")
    db.commit()
    return _app_out(db, app_row)


@router.post("/drives/{drive_id}/applications/bulk")
def bulk_applications(drive_id: str, body: BulkIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    d = _get_drive(db, drive_id, user.institution_id)
    if body.status not in APPLICATION_STATUSES:
        raise HTTPException(400, "Invalid application status")
    updated = []
    for aid in body.application_ids:
        a = db.query(DriveApplication).filter_by(id=aid, drive_id=d.id, institution_id=user.institution_id).first()
        if a:
            updated.append(_set_application_status(db, a, body.status, user.id, body.remarks))
    return {"updated_count": len(updated), "applications": updated}


class StatusIn(BaseModel):
    status: str
    remarks: str | None = None


@router.patch("/applications/{application_id}/status")
def set_application_status(application_id: str, body: StatusIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    a = db.query(DriveApplication).filter_by(id=application_id, institution_id=user.institution_id).first()
    if not a:
        raise HTTPException(404, "Application not found")
    if body.status not in APPLICATION_STATUSES:
        raise HTTPException(400, "Invalid application status")
    return _set_application_status(db, a, body.status, user.id, body.remarks)


@router.get("/drives/{drive_id}/applications")
def drive_applications(drive_id: str, user: User = Depends(officer_read), db: Session = Depends(get_db)):
    d = _get_drive(db, drive_id, user.institution_id)
    rows = (
        db.query(DriveApplication)
        .filter_by(drive_id=d.id, institution_id=user.institution_id)
        .order_by(DriveApplication.created_at).all()
    )
    return [_app_out(db, a) for a in rows]


@router.get("/drives/{drive_id}/applications/export")
def export_applications(
    drive_id: str,
    format: str = "csv",
    status: str = "shortlisted",
    user: User = Depends(officer),
    db: Session = Depends(get_db),
):
    d = _get_drive(db, drive_id, user.institution_id)
    q = db.query(DriveApplication).filter_by(drive_id=d.id, institution_id=user.institution_id)
    if status != "all":
        if status not in APPLICATION_STATUSES:
            raise HTTPException(400, "Invalid status filter")
        q = q.filter_by(status=status)
    rows = q.order_by(DriveApplication.created_at).all()
    headers = ["Student", "Email", "Roll No", "Programme", "Status", "Drive"]
    data_rows = []
    for a in rows:
        stu = db.get(User, a.student_id)
        ctx = student_context(db, stu) if stu else {}
        data_rows.append([
            stu.name if stu else "", stu.email if stu else "", stu.roll_number or "" if stu else "",
            ctx.get("course_name") or "", a.status, d.title,
        ])
    if format == "xlsx":
        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.append(headers)
        for r in data_rows:
            ws.append(r)
        buf = io.BytesIO()
        wb.save(buf)
        return Response(
            content=buf.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="shortlist-{d.id}.xlsx"'},
        )
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(headers)
    w.writerows(data_rows)
    return Response(
        content=buf.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="shortlist-{d.id}.csv"'},
    )


class PlacementIn(BaseModel):
    package_lpa: float
    offer_date: date | None = None
    joined: bool = False


@router.post("/applications/{application_id}/placement", status_code=201)
def record_placement(application_id: str, body: PlacementIn, user: User = Depends(officer), db: Session = Depends(get_db)):
    a = db.query(DriveApplication).filter_by(id=application_id, institution_id=user.institution_id).first()
    if not a:
        raise HTTPException(404, "Application not found")
    if db.query(Placement).filter_by(application_id=a.id).first():
        raise HTTPException(409, "Placement already recorded for this application")
    p = Placement(
        institution_id=user.institution_id, application_id=a.id,
        package_lpa=body.package_lpa, offer_date=body.offer_date, joined=body.joined,
    )
    db.add(p)
    a.status = "selected"
    a.updated_by = user.id
    profile = db.query(PlacementProfile).filter_by(student_id=a.student_id).first()
    if profile:
        profile.status = "placed"
    db.commit(); db.refresh(p)
    notify(db, a.student_id, "Placement recorded", f"Package: {body.package_lpa} LPA. Congratulations!", "INFO", link="placement")
    db.commit()
    return {
        "id": p.id, "application_id": p.application_id, "package_lpa": p.package_lpa,
        "offer_date": p.offer_date.isoformat() if p.offer_date else None, "joined": p.joined,
    }


@router.get("/stats")
def placement_stats(user: User = Depends(officer_read), db: Session = Depends(get_db)):
    if user.role == "hod":
        if not user.department_id:
            return {"eligible_students": 0, "placed_percent": 0.0, "total_placements": 0,
                    "average_package_lpa": 0.0, "highest_package_lpa": 0.0,
                    "company_wise": {}, "programme_wise": {}}
        sem_ids = [
            s.id for s in db.query(Semester).join(Course)
            .filter(Course.department_id == user.department_id, Course.institution_id == user.institution_id).all()
        ]
        student_ids = {
            e.user_id for e in db.query(StudentEnrollment).filter(StudentEnrollment.semester_id.in_(sem_ids)).all()
        } if sem_ids else set()
    else:
        student_ids = {u.id for u in db.query(User).filter_by(role="student", institution_id=user.institution_id).all()}

    profiles = (
        db.query(PlacementProfile)
        .filter(PlacementProfile.student_id.in_(student_ids), PlacementProfile.status.in_(["registered", "placed"]))
        .all() if student_ids else []
    )
    placed_profiles = [p for p in profiles if p.status == "placed"]
    placed_percent = round(len(placed_profiles) / len(profiles) * 100, 2) if profiles else 0.0

    placements = []
    company_wise: dict[str, int] = {}
    programme_wise: dict[str, int] = {}
    if student_ids:
        placements = (
            db.query(Placement)
            .join(DriveApplication, DriveApplication.id == Placement.application_id)
            .filter(Placement.institution_id == user.institution_id, DriveApplication.student_id.in_(student_ids))
            .all()
        )
    for pl in placements:
        a = db.get(DriveApplication, pl.application_id)
        if not a:
            continue
        d = db.get(PlacementDrive, a.drive_id)
        comp = db.get(Company, d.company_id) if d else None
        cname = comp.name if comp else "Unknown"
        company_wise[cname] = company_wise.get(cname, 0) + 1
        stu = db.get(User, a.student_id)
        prog = student_context(db, stu)["course_name"] if stu else None
        programme_wise[prog or "Unknown"] = programme_wise.get(prog or "Unknown", 0) + 1

    packages = [pl.package_lpa for pl in placements]
    return {
        "eligible_students": len(student_ids),
        "registered_students": len(profiles),
        "placed_students": len(placed_profiles),
        "placed_percent": placed_percent,
        "total_placements": len(placements),
        "average_package_lpa": round(sum(packages) / len(packages), 2) if packages else 0.0,
        "highest_package_lpa": max(packages) if packages else 0.0,
        "company_wise": company_wise,
        "programme_wise": programme_wise,
    }
