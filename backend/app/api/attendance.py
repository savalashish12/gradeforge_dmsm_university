"""Attendance routes (Phase 10) — daily key system.

Lifecycle: teacher creates session (inactive) -> start returns a 6-char key
ONCE for on-screen display (only SHA-256 hash is stored) -> students/teachers
mark with the key inside the validity window -> session expires or is closed.

Access model:
- instructor : create/start/close/mark-others only for their assigned
  (subject, division) pairs (TeacherSubject); mark self with key for those.
- student    : mark self with key only when enrolled in the session's
  semester + division; sees own records + aggregate counts, never the roster.
- admin/hod  : full control inside their institution.
Every query is scoped to the caller's institution_id.
"""
import csv
import hashlib
import hmac
import io
import time
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.core.scope import (
    allowed_subject_ids,
    require_subject_in_scope,
)
from app.models.models import (
    AttendanceRecord,
    AttendanceSession,
    Course,
    Division,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)
from app.services.attendance_key import generate_key, hash_key, verify_key
from app.services.audit import write_audit

router = APIRouter(prefix="/attendance", tags=["attendance"])

SESSION_TYPES = ("ENTRY", "EXIT")
RECORD_STATUSES = ("PRESENT", "ABSENT")


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _get_session(db: Session, session_id: str, user: User) -> AttendanceSession:
    s = db.get(AttendanceSession, session_id)
    if not s:
        raise HTTPException(404, "Session not found")
    if s.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    return s


def _subject_semester(db: Session, session: AttendanceSession) -> Semester:
    sub = db.get(Subject, session.subject_id)
    sem = db.get(Semester, sub.semester_id) if sub else None
    if not sem:
        raise HTTPException(404, "Session subject/semester not found")
    return sem


def _is_staff(user: User) -> bool:
    return user.role in ("admin", "hod")


def _require_teacher_of(db: Session, session: AttendanceSession, user: User) -> None:
    """Instructors must be assigned to this (subject, division); staff pass."""
    if _is_staff(user):
        return
    if user.role != "instructor":
        raise HTTPException(403, "Only the assigned teacher can manage this session")
    assigned = (
        db.query(TeacherSubject)
        .filter_by(
            user_id=user.id,
            subject_id=session.subject_id,
            division_id=session.division_id,
        )
        .first()
    )
    if not assigned:
        raise HTTPException(403, "You are not assigned to this subject/division")


def _require_eligible_student(
    db: Session, session: AttendanceSession, student_id: str, institution_id: str
) -> None:
    """Student must be enrolled in the session's semester; division must match
    when the enrollment pins one (wrong-division students are rejected)."""
    sem = _subject_semester(db, session)
    enr = (
        db.query(StudentEnrollment)
        .filter_by(
            user_id=student_id,
            semester_id=sem.id,
            institution_id=institution_id,
        )
        .first()
    )
    if not enr:
        raise HTTPException(403, "You are not enrolled in this class")
    if enr.division_id and enr.division_id != session.division_id:
        raise HTTPException(403, "This session is for a different division")


def _check_markable(session: AttendanceSession) -> None:
    if not session.is_active:
        raise HTTPException(400, "Session is not active")
    exp = _aware(session.expires_at)
    if exp and exp <= _utcnow():
        session.is_active = False
        raise HTTPException(400, "Session expired")


def _names(db: Session, sessions: list[AttendanceSession]) -> tuple[dict, dict]:
    sub_ids = {s.subject_id for s in sessions}
    div_ids = {s.division_id for s in sessions}
    subs = (
        {x.id: x.name for x in db.query(Subject).filter(Subject.id.in_(sub_ids)).all()}
        if sub_ids
        else {}
    )
    divs = (
        {x.id: x.name for x in db.query(Division).filter(Division.id.in_(div_ids)).all()}
        if div_ids
        else {}
    )
    return subs, divs


def _counts(db: Session, session_id: str) -> dict:
    rows = db.query(AttendanceRecord).filter_by(session_id=session_id).all()
    return {
        "marked_count": len(rows),
        "present_count": sum(1 for r in rows if r.status == "PRESENT"),
        "absent_count": sum(1 for r in rows if r.status == "ABSENT"),
    }


def _hod_filter_sessions(
    db: Session, sessions: list[AttendanceSession], user: User
) -> list[AttendanceSession]:
    """HODs with a department only see their department's sessions."""
    if user.role != "hod":
        return sessions
    allowed = allowed_subject_ids(db, user)
    if allowed is None:
        return sessions
    return [s for s in sessions if s.subject_id in allowed]


def _session_out(db: Session, s: AttendanceSession) -> dict:
    subs, divs = _names(db, [s])
    return {
        "id": s.id,
        "subject_id": s.subject_id,
        "subject_name": subs.get(s.subject_id),
        "division_id": s.division_id,
        "division_name": divs.get(s.division_id),
        "session_type": s.session_type,
        "session_date": s.session_date.isoformat(),
        "validity_minutes": s.validity_minutes,
        "is_active": s.is_active,
        "mode": s.mode,
        "started_at": s.started_at.isoformat() if s.started_at else None,
        "expires_at": s.expires_at.isoformat() if s.expires_at else None,
        **_counts(db, s.id),
    }


# ---------------------------------------------------------------------------
# teacher: create / start / close
# ---------------------------------------------------------------------------


class SessionIn(BaseModel):
    subject_id: str
    division_id: str
    session_type: str = "ENTRY"
    session_date: date | None = None
    validity_minutes: int = 2
    mode: str = "both"  # P2: key | qr | both


@router.post("/sessions", status_code=201)
def create_session(
    body: SessionIn,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    if body.session_type not in SESSION_TYPES:
        raise HTTPException(400, "session_type must be ENTRY or EXIT")
    if body.mode not in ("key", "qr", "both"):
        raise HTTPException(400, "mode must be key, qr or both")
    sub = db.get(Subject, body.subject_id)
    if not sub:
        raise HTTPException(404, "Subject not found")
    div = db.get(Division, body.division_id)
    if not div:
        raise HTTPException(404, "Division not found")

    s = AttendanceSession(
        institution_id=user.institution_id,
        subject_id=sub.id,
        division_id=div.id,
        created_by=user.id,
        session_type=body.session_type,
        session_date=body.session_date or date.today(),
        validity_minutes=max(1, body.validity_minutes),
        mode=body.mode,
    )
    if user.role == "instructor":
        _require_teacher_of(db, s, user)
    require_subject_in_scope(db, s.subject_id, user)
    db.add(s)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A session already exists for this class and day")
    db.refresh(s)
    return _session_out(db, s)


class StartIn(BaseModel):
    validity_minutes: int | None = None


@router.post("/sessions/{session_id}/start")
def start_session(
    session_id: str,
    body: StartIn | None = None,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    """Activate the session and return the plaintext key ONCE for display.
    Re-starting rotates the key and extends the window."""
    s = _get_session(db, session_id, user)
    _require_teacher_of(db, s, user)
    require_subject_in_scope(db, s.subject_id, user)
    if body and body.validity_minutes:
        s.validity_minutes = max(1, body.validity_minutes)

    key = generate_key()
    s.key_hash = hash_key(key)
    s.started_at = _utcnow()
    s.expires_at = _utcnow() + timedelta(minutes=s.validity_minutes)
    s.is_active = True
    db.commit()
    db.refresh(s)
    return {**_session_out(db, s), "key": key}


@router.post("/sessions/{session_id}/close")
def close_session(
    session_id: str,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    s = _get_session(db, session_id, user)
    _require_teacher_of(db, s, user)
    require_subject_in_scope(db, s.subject_id, user)
    s.is_active = False
    db.commit()
    return _session_out(db, s)


# ---------------------------------------------------------------------------
# mark attendance
# ---------------------------------------------------------------------------


class MarkIn(BaseModel):
    session_id: str
    key: str | None = None
    user_id: str | None = None  # teacher marking someone else
    status: str = "PRESENT"
    device_info: str | None = None


@router.post("/mark", status_code=201)
def mark_attendance(
    body: MarkIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.status not in RECORD_STATUSES:
        raise HTTPException(400, "status must be PRESENT or ABSENT")
    s = _get_session(db, body.session_id, user)

    target_id = body.user_id or user.id
    marking_other = target_id != user.id

    if marking_other:
        # Teacher-driven marking (e.g. absentees) — no key needed.
        if user.role == "student":
            raise HTTPException(403, "Students can only mark themselves")
        _require_teacher_of(db, s, user)
        require_subject_in_scope(db, s.subject_id, user)
        target = db.get(User, target_id)
        if not target or target.institution_id != user.institution_id:
            raise HTTPException(404, "Student not found")
        if target.role != "student":
            raise HTTPException(400, "Only student attendance can be recorded this way")
        _require_eligible_student(db, s, target_id, user.institution_id)
    else:
        # Self marking — key + eligibility required.
        try:
            _check_markable(s)
        except HTTPException:
            db.commit()  # persist auto-deactivation on expiry
            raise
        if s.mode == "qr":
            raise HTTPException(400, "This session accepts QR attendance only")
        if not body.key or not verify_key(body.key, s.key_hash or ""):
            raise HTTPException(400, "Invalid key")
        if user.role == "student":
            _require_eligible_student(db, s, user.id, user.institution_id)
        elif user.role == "instructor":
            _require_teacher_of(db, s, user)
        else:
            require_subject_in_scope(db, s.subject_id, user)
        # admin/hod marking themselves: no eligibility check

    rec = AttendanceRecord(
        institution_id=user.institution_id,
        session_id=s.id,
        user_id=target_id,
        status=body.status,
        device_info=body.device_info,
    )
    db.add(rec)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Attendance already marked for this session")
    db.refresh(rec)
    return {
        "id": rec.id,
        "session_id": rec.session_id,
        "user_id": rec.user_id,
        "status": rec.status,
        "marked_at": rec.marked_at.isoformat() if rec.marked_at else None,
    }


# ---------------------------------------------------------------------------
# P2: QR attendance (alongside key flow)
# ---------------------------------------------------------------------------

QR_WINDOW_SECONDS = 20
_qr_hits: dict[str, list[float]] = {}


def _qr_window() -> int:
    return int(time.time()) // QR_WINDOW_SECONDS


def _qr_signature(session_id: str, window: int) -> str:
    msg = f"{session_id}:{window}".encode()
    return hmac.new(settings.qr_secret().encode(), msg, hashlib.sha256).hexdigest()


def _qr_token(session_id: str, window: int | None = None) -> str:
    w = _qr_window() if window is None else window
    return f"{session_id}.{w}.{_qr_signature(session_id, w)}"


def _verify_qr_token(token: str) -> str:
    parts = (token or "").split(".")
    if len(parts) != 3:
        raise HTTPException(400, "Invalid QR token")
    session_id, window_s, sig = parts
    try:
        window = int(window_s)
    except ValueError:
        raise HTTPException(400, "Invalid QR token")
    now = _qr_window()
    if window not in (now, now - 1):
        raise HTTPException(400, "QR expired")
    if not hmac.compare_digest(_qr_signature(session_id, window), sig):
        raise HTTPException(400, "Invalid QR token")
    return session_id


def _qr_rate_limit(user_id: str) -> None:
    now = time.time()
    hits = [t for t in _qr_hits.get(user_id, []) if now - t < 60]
    if len(hits) >= 10:
        raise HTTPException(429, "Too many QR attempts, try again shortly")
    hits.append(now)
    _qr_hits[user_id] = hits


def _markable_or_commit(db: Session, s: AttendanceSession) -> None:
    try:
        _check_markable(s)
    except HTTPException:
        db.commit()
        raise


@router.get("/sessions/{session_id}/qr")
def session_qr(
    session_id: str,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    s = _get_session(db, session_id, user)
    _require_teacher_of(db, s, user)
    require_subject_in_scope(db, s.subject_id, user)
    _markable_or_commit(db, s)
    if s.mode == "key":
        raise HTTPException(400, "QR is not enabled for this session")
    window = _qr_window()
    return {
        "session_id": s.id,
        "token": _qr_token(s.id, window),
        "expires_in": QR_WINDOW_SECONDS - (int(time.time()) % QR_WINDOW_SECONDS),
        "window": window,
        "mode": s.mode,
    }


class MarkQrIn(BaseModel):
    token: str
    device_hash: str | None = None


@router.post("/mark-qr", status_code=201)
def mark_qr(
    body: MarkQrIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _qr_rate_limit(user.id)
    session_id = _verify_qr_token(body.token)
    s = _get_session(db, session_id, user)
    if s.mode == "key":
        raise HTTPException(400, "QR is not enabled for this session")
    _markable_or_commit(db, s)
    if user.role == "student":
        _require_eligible_student(db, s, user.id, user.institution_id)
    elif user.role == "instructor":
        _require_teacher_of(db, s, user)
    else:
        require_subject_in_scope(db, s.subject_id, user)
    existing = db.query(AttendanceRecord).filter_by(session_id=s.id, user_id=user.id).first()
    if existing:
        raise HTTPException(409, "Attendance already marked for this session")
    rec = AttendanceRecord(
        institution_id=user.institution_id, session_id=s.id, user_id=user.id,
        status="PRESENT", method="qr", device_hash=body.device_hash,
    )
    db.add(rec)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Attendance already marked for this session")
    db.refresh(rec)
    return {
        "id": rec.id, "session_id": rec.session_id, "user_id": rec.user_id,
        "status": rec.status, "method": rec.method, "device_hash": rec.device_hash,
        "marked_at": rec.marked_at.isoformat() if rec.marked_at else None,
    }


class ManualIn(BaseModel):
    user_id: str
    reason: str


@router.post("/sessions/{session_id}/manual", status_code=201)
def mark_manual(
    session_id: str,
    body: ManualIn,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    if not (body.reason or "").strip():
        raise HTTPException(400, "A reason is required for manual attendance")
    s = _get_session(db, session_id, user)
    _require_teacher_of(db, s, user)
    require_subject_in_scope(db, s.subject_id, user)
    target = db.get(User, body.user_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(404, "Student not found")
    if target.role != "student":
        raise HTTPException(400, "Only student attendance can be recorded this way")
    _require_eligible_student(db, s, target.id, user.institution_id)
    existing = db.query(AttendanceRecord).filter_by(session_id=s.id, user_id=target.id).first()
    if existing:
        raise HTTPException(409, "Attendance already marked for this session")
    rec = AttendanceRecord(
        institution_id=user.institution_id, session_id=s.id, user_id=target.id,
        status="PRESENT", method="manual", reason=body.reason.strip(),
    )
    db.add(rec)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Attendance already marked for this session")
    db.refresh(rec)
    write_audit(db, user, "attendance_manual", "attendance_record", rec.id, {"session_id": s.id, "student_id": target.id})
    db.commit()
    return {
        "id": rec.id, "session_id": rec.session_id, "user_id": rec.user_id,
        "status": rec.status, "method": rec.method, "reason": rec.reason,
        "marked_at": rec.marked_at.isoformat() if rec.marked_at else None,
    }


@router.get("/sessions/{session_id}/suspicious")
def session_suspicious(
    session_id: str,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    s = _get_session(db, session_id, user)
    _require_teacher_of(db, s, user)
    require_subject_in_scope(db, s.subject_id, user)
    rows = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == s.id, AttendanceRecord.device_hash.isnot(None))
        .all()
    )
    groups: dict[str, list[str]] = {}
    for r in rows:
        groups.setdefault(r.device_hash, []).append(r.user_id)
    flagged = [
        {"device_hash": dh, "count": len(uids), "user_ids": sorted(uids)}
        for dh, uids in groups.items() if len(uids) >= 3
    ]
    flagged.sort(key=lambda x: x["count"], reverse=True)
    return {"session_id": s.id, "suspicious": flagged}


@router.get("/subject/{subject_id}/export.csv")
def subject_attendance_export(
    subject_id: str,
    user: User = Depends(require_roles("instructor", "admin", "hod")),
    db: Session = Depends(get_db),
):
    sub = db.get(Subject, subject_id)
    sem = db.get(Semester, sub.semester_id) if sub else None
    course = db.get(Course, sem.course_id) if sem else None
    if not sub or not course or course.institution_id != user.institution_id:
        raise HTTPException(404, "Subject not found")
    if user.role == "instructor":
        assigned = db.query(TeacherSubject).filter_by(user_id=user.id, subject_id=sub.id).first()
        if not assigned:
            raise HTTPException(403, "You are not assigned to this subject")
    else:
        require_subject_in_scope(db, sub.id, user)
    sessions = {
        s.id: s for s in db.query(AttendanceSession).filter_by(
            subject_id=sub.id, institution_id=user.institution_id
        ).all()
    }
    records = (
        db.query(AttendanceRecord, User)
        .join(User, User.id == AttendanceRecord.user_id)
        .filter(AttendanceRecord.session_id.in_(sessions.keys()))
        .order_by(AttendanceRecord.marked_at)
        .all()
        if sessions else []
    )
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["date", "roll_no", "name", "entry", "exit"])
    for rec, stu in records:
        sess = sessions[rec.session_id]
        at = rec.marked_at.isoformat() if rec.marked_at else ""
        w.writerow([
            sess.session_date.isoformat(), stu.roll_number or "", stu.name,
            at if sess.session_type == "ENTRY" else "",
            at if sess.session_type == "EXIT" else "",
        ])
    return Response(
        content=buf.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=attendance-{sub.id}.csv"},
    )


# ---------------------------------------------------------------------------
# reads
# ---------------------------------------------------------------------------


def _record_out(db: Session, r: AttendanceRecord, subs: dict, divs: dict, users: dict) -> dict:
    s = db.get(AttendanceSession, r.session_id)
    return {
        "id": r.id,
        "session_id": r.session_id,
        "session_type": s.session_type if s else None,
        "session_date": s.session_date.isoformat() if s and s.session_date else None,
        "subject_id": s.subject_id if s else None,
        "subject_name": subs.get(s.subject_id) if s else None,
        "division_id": s.division_id if s else None,
        "division_name": divs.get(s.division_id) if s else None,
        "user_id": r.user_id,
        "user_name": users.get(r.user_id),
        "status": r.status,
        "method": getattr(r, "method", "key"),
        "device_hash": r.device_hash,
        "marked_at": r.marked_at.isoformat() if r.marked_at else None,
    }


def _enrich(db: Session, records: list[AttendanceRecord]) -> list[dict]:
    sess = {r.session_id for r in records}
    sessions = db.query(AttendanceSession).filter(AttendanceSession.id.in_(sess)).all() if sess else []
    subs, divs = _names(db, sessions)
    uids = {r.user_id for r in records}
    users = (
        {u.id: u.name for u in db.query(User).filter(User.id.in_(uids)).all()}
        if uids
        else {}
    )
    return [_record_out(db, r, subs, divs, users) for r in records]


@router.get("/today")
def today(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Today's sessions relevant to the caller, each with counts (+ own mark)."""
    today_d = date.today()
    q = db.query(AttendanceSession).filter(
        AttendanceSession.institution_id == user.institution_id,
        AttendanceSession.session_date == today_d,
    )
    sessions = q.order_by(AttendanceSession.created_at.desc()).all()

    if user.role == "student":
        enrs = db.query(StudentEnrollment).filter_by(
            user_id=user.id, institution_id=user.institution_id
        ).all()
        div_ids = {e.division_id for e in enrs if e.division_id}
        sem_ids = {e.semester_id for e in enrs}
        sub_ids = (
            {s.id for s in db.query(Subject).filter(Subject.semester_id.in_(sem_ids)).all()}
            if sem_ids
            else set()
        )
        sessions = [s for s in sessions if s.division_id in div_ids or s.subject_id in sub_ids]
    elif user.role == "instructor":
        pairs = {
            (t.subject_id, t.division_id)
            for t in db.query(TeacherSubject).filter_by(user_id=user.id).all()
        }
        sessions = [s for s in sessions if (s.subject_id, s.division_id) in pairs]
    sessions = _hod_filter_sessions(db, sessions, user)

    mine = (
        {
            r.session_id: r.status
            for r in db.query(AttendanceRecord).filter_by(user_id=user.id).all()
        }
    )
    out = [_session_out(db, s) for s in sessions]
    for row in out:
        row["my_status"] = mine.get(row["id"])
    return out


@router.get("/history")
def history(
    division_id: str | None = None,
    subject_id: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Class records for staff; students always see only their own."""
    sq = db.query(AttendanceSession).filter(
        AttendanceSession.institution_id == user.institution_id
    )
    if division_id:
        sq = sq.filter(AttendanceSession.division_id == division_id)
    if subject_id:
        sq = sq.filter(AttendanceSession.subject_id == subject_id)
    if date_from:
        sq = sq.filter(AttendanceSession.session_date >= date_from)
    if date_to:
        sq = sq.filter(AttendanceSession.session_date <= date_to)
    sessions = sq.all()

    if user.role == "student":
        recs = (
            db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.user_id == user.id,
                AttendanceRecord.session_id.in_([s.id for s in sessions]),
            )
            .order_by(AttendanceRecord.marked_at.desc())
            .all()
            if sessions
            else []
        )
        return _enrich(db, recs)

    if user.role == "instructor":
        pairs = {
            (t.subject_id, t.division_id)
            for t in db.query(TeacherSubject).filter_by(user_id=user.id).all()
        }
        sessions = [s for s in sessions if (s.subject_id, s.division_id) in pairs]
    sessions = _hod_filter_sessions(db, sessions, user)

    recs = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id.in_([s.id for s in sessions]))
        .order_by(AttendanceRecord.marked_at.desc())
        .all()
        if sessions
        else []
    )
    return _enrich(db, recs)


@router.get("/my-own")
def my_own(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    recs = (
        db.query(AttendanceRecord)
        .filter_by(user_id=user.id)
        .order_by(AttendanceRecord.marked_at.desc())
        .all()
    )
    return _enrich(db, recs)


@router.get("/summary")
def attendance_summary(
    user_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Per-subject attendance % for one user. Defaults to self; students can
    only view themselves, staff may pass user_id. Only sessions that actually
    started count toward the total."""
    target = user
    if user_id and user_id != user.id:
        if user.role == "student":
            raise HTTPException(403, "Students can only view their own summary")
        target = db.get(User, user_id)
        if not target or target.institution_id != user.institution_id:
            raise HTTPException(404, "User not found")

    sessions = (
        db.query(AttendanceSession)
        .filter(
            AttendanceSession.institution_id == user.institution_id,
            AttendanceSession.started_at.is_not(None),
        )
        .all()
    )
    if target.role == "student":
        div_ids = {
            e.division_id
            for e in db.query(StudentEnrollment).filter_by(
                user_id=target.id, institution_id=target.institution_id
            ).all()
            if e.division_id
        }
        sessions = [s for s in sessions if s.division_id in div_ids]
    elif target.role == "instructor":
        pairs = {
            (t.subject_id, t.division_id)
            for t in db.query(TeacherSubject).filter_by(user_id=target.id).all()
        }
        sessions = [s for s in sessions if (s.subject_id, s.division_id) in pairs]
    # hod/admin target: all started institution sessions.

    present_ids = {
        r.session_id
        for r in db.query(AttendanceRecord)
        .filter_by(user_id=target.id, status="PRESENT")
        .all()
    }
    by_subject: dict[str, dict] = {}
    for s in sessions:
        cell = by_subject.setdefault(s.subject_id, {"present": 0, "total": 0})
        cell["total"] += 1
        if s.id in present_ids:
            cell["present"] += 1

    names = (
        {x.id: x.name for x in db.query(Subject).filter(Subject.id.in_(by_subject)).all()}
        if by_subject
        else {}
    )
    return {
        "user_id": target.id,
        "subjects": [
            {
                "subject_id": sid,
                "subject_name": names.get(sid, "—"),
                "present": v["present"],
                "total": v["total"],
                "pct": round(v["present"] / v["total"] * 100, 1) if v["total"] else None,
            }
            for sid, v in sorted(by_subject.items(), key=lambda kv: names.get(kv[0], ""))
        ],
    }


@router.get("/sessions/{session_id}/status")
def session_status(
    session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Session detail + counts. Students get their own mark only; staff get the roster."""
    s = _get_session(db, session_id, user)
    require_subject_in_scope(db, s.subject_id, user)
    out = _session_out(db, s)
    recs = db.query(AttendanceRecord).filter_by(session_id=s.id).all()
    if user.role == "student":
        own = next((r for r in recs if r.user_id == user.id), None)
        out["my_status"] = own.status if own else None
        return out
    if user.role == "instructor":
        _require_teacher_of(db, s, user)
    out["records"] = _enrich(db, recs)
    return out
