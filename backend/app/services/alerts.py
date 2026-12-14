"""P4 early-warning alerts: pure evaluation + sender (in-app always, email per prefs).

evaluate_all(db, now) only computes due alerts (injectable clock for tests).
run_alerts(db, now, dry_run) dedupes (7 days + weekly period), writes
alert_log rows, sends in-app notifications, and emails digests (one per
teacher / per HOD, individual for students and junior guardians).
"""
import html
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import (
    AlertLog,
    Course,
    NotificationPref,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)
from app.services.notification_service import notify

KOLKATA = ZoneInfo("Asia/Kolkata")
UNIVERSITY = "DMSM University (Dakshin Maharashtra Shikshan Mandal University)"


def period_key(now: datetime) -> str:
    iso = now.astimezone(KOLKATA).isocalendar()
    return f"{iso[0]}-W{iso[1]:02d}"


def evaluate_all(db: Session, now: datetime) -> list[dict]:
    """Due early-warning alerts across all students (no writes)."""
    from app.api.performance import _student_inputs

    due: list[dict] = []
    students = db.query(User).filter_by(role="student").all()
    for stu in students:
        perf = _student_inputs(db, stu)
        base = {"student_id": stu.id, "period_key": period_key(now)}
        if perf["attendance_pct"] < settings.ALERT_ATTENDANCE_THRESHOLD:
            due.append({**base, "alert_type": "low_attendance", "detail": {
                "attendance_pct": perf["attendance_pct"],
                "threshold": settings.ALERT_ATTENDANCE_THRESHOLD,
            }})
        failing = [
            {"subject_name": s["subject_name"], "pct": s["pct"]}
            for s in perf["subjects"] if s["pct"] < settings.ALERT_MARKS_THRESHOLD
        ]
        if failing:
            due.append({**base, "alert_type": "low_marks", "detail": {
                "subjects": failing, "threshold": settings.ALERT_MARKS_THRESHOLD,
            }})
        if perf["composite"] < settings.ALERT_COMPOSITE_THRESHOLD:
            due.append({**base, "alert_type": "low_composite", "detail": {
                "composite": perf["composite"], "classification": perf["classification"],
                "threshold": settings.ALERT_COMPOSITE_THRESHOLD,
            }})
        if perf["assignments_pct"] < settings.ALERT_SUBMISSION_THRESHOLD:
            due.append({**base, "alert_type": "missing_submissions", "detail": {
                "assignments_pct": perf["assignments_pct"],
                "threshold": settings.ALERT_SUBMISSION_THRESHOLD,
            }})
    return due


def _describe(alert: dict) -> str:
    d = alert.get("detail") or {}
    t = alert["alert_type"]
    if t == "low_attendance":
        return f"Attendance is {d.get('attendance_pct')}% (below {d.get('threshold')}%)"
    if t == "low_marks":
        subs = ", ".join(f"{s['subject_name']} {s['pct']}%" for s in d.get("subjects", []))
        return f"Marks below {d.get('threshold')}% in: {subs}"
    if t == "low_composite":
        return f"Composite score is {d.get('composite')}% ({d.get('classification')})"
    if t == "missing_submissions":
        return f"Assignment submissions are {d.get('assignments_pct')}% (below {d.get('threshold')}%)"
    return t


def _email_enabled(db: Session, user_id: str) -> bool:
    prefs = db.query(NotificationPref).filter_by(user_id=user_id).first()
    return True if prefs is None else bool(prefs.email_enabled)


def _student_teacher_ids(db: Session, student: User) -> list[str]:
    sem_ids = [
        e.semester_id for e in db.query(StudentEnrollment)
        .filter_by(user_id=student.id, institution_id=student.institution_id).all()
    ]
    if not sem_ids:
        return []
    rows = (
        db.query(TeacherSubject.user_id)
        .join(Subject, Subject.id == TeacherSubject.subject_id)
        .filter(Subject.semester_id.in_(sem_ids))
        .distinct().all()
    )
    return [r[0] for r in rows]


def _student_hod_ids(db: Session, student: User) -> list[str]:
    dept_ids = set()
    for e in db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all():
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if course and course.department_id:
            dept_ids.add(course.department_id)
    if not dept_ids:
        return []
    return [u.id for u in db.query(User).filter(
        User.role == "hod", User.department_id.in_(dept_ids)
    ).all()]


def _student_wing(db: Session, student: User) -> str | None:
    for e in db.query(StudentEnrollment).filter_by(
        user_id=student.id, institution_id=student.institution_id
    ).all():
        sem = db.get(Semester, e.semester_id)
        course = db.get(Course, sem.course_id) if sem else None
        if course and course.wing:
            return course.wing
    return None


def _render_email(title: str, lines: list[str]) -> tuple[str, str]:
    link = settings.PUBLIC_BASE_URL.rstrip("/")
    text = "\n".join([UNIVERSITY, "", title, "", *lines, "", f"Student dashboard: {link}"])
    body = "".join(f"<p>{html.escape(line)}</p>" for line in lines)
    page = (
        f"<html><body><h2>{html.escape(UNIVERSITY)}</h2><h3>{html.escape(title)}</h3>"
        f"{body}<p><a href=\"{html.escape(link)}\">Open GradeForge dashboard</a></p></body></html>"
    )
    return text, page


def _send_email(to_addr: str, subject: str, text: str, html_body: str) -> bool:
    if not settings.SMTP_HOST:
        return False
    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM or settings.SMTP_USER or "no-reply@gradeforge.local"
    msg["To"] = to_addr
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html_body, subtype="html")
    if settings.SMTP_PORT == 465:
        server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
    else:
        server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
    try:
        if settings.SMTP_PORT != 465 and settings.SMTP_USER:
            server.starttls()
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)
        return True
    finally:
        try:
            server.quit()
        except Exception:
            server.close()


def _recent_sent(db: Session, student_id: str, alert_type: str, channel: str, now: datetime) -> bool:
    cutoff = now - timedelta(days=7)
    return (
        db.query(AlertLog.id)
        .filter(
            AlertLog.student_id == student_id,
            AlertLog.alert_type == alert_type,
            AlertLog.channel == channel,
            AlertLog.created_at >= cutoff,
            AlertLog.status.in_(["sent", "dry_run"]),
        ).first()
        is not None
    )


def _period_row(db: Session, student_id: str, alert_type: str, period: str, channel: str):
    return db.query(AlertLog).filter_by(
        student_id=student_id, alert_type=alert_type, period_key=period, channel=channel
    ).first()


def run_alerts(db: Session, now: datetime | None = None, dry_run: bool | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    dry = settings.ALERTS_DRY_RUN if dry_run is None else dry_run
    period = period_key(now)
    due = evaluate_all(db, now)
    summary = {"period_key": period, "dry_run": dry, "due": len(due), "sent": 0, "skipped": 0, "failed": 0, "emails_sent": 0}

    pending: list[tuple[dict, str]] = []
    for alert in due:
        stu = db.get(User, alert["student_id"])
        for channel in ("inapp", "email"):
            if _recent_sent(db, alert["student_id"], alert["alert_type"], channel, now) or _period_row(
                db, alert["student_id"], alert["alert_type"], period, channel
            ):
                if not _period_row(db, alert["student_id"], alert["alert_type"], period, channel):
                    db.add(AlertLog(
                        institution_id=stu.institution_id, student_id=stu.id,
                        alert_type=alert["alert_type"], period_key=period, channel=channel,
                        status="skipped", detail=alert["detail"],
                    ))
                    db.flush()
                summary["skipped"] += 1
                continue
            pending.append((alert, channel))

    if dry:
        for alert, channel in pending:
            stu = db.get(User, alert["student_id"])
            db.add(AlertLog(
                institution_id=stu.institution_id, student_id=stu.id,
                alert_type=alert["alert_type"], period_key=period, channel=channel,
                status="dry_run", detail=alert["detail"],
            ))
            summary["sent"] += 1
        db.commit()
        summary["due"] = len(due)
        return summary

    email_pending: list[dict] = []
    for alert, channel in pending:
        stu = db.get(User, alert["student_id"])
        if channel == "inapp":
            try:
                notify(db, stu.id, f"Early warning: {alert['alert_type'].replace('_', ' ')}",
                       _describe(alert), "INFO", link="performance")
                db.add(AlertLog(
                    institution_id=stu.institution_id, student_id=stu.id,
                    alert_type=alert["alert_type"], period_key=period, channel=channel,
                    status="sent", detail=alert["detail"],
                ))
                summary["sent"] += 1
            except Exception:
                db.add(AlertLog(
                    institution_id=stu.institution_id, student_id=stu.id,
                    alert_type=alert["alert_type"], period_key=period, channel=channel,
                    status="failed", detail=alert["detail"],
                ))
                summary["failed"] += 1
        else:
            email_pending.append(alert)
    db.commit()

    groups: dict[tuple[str, str], dict] = {}
    deliveries: dict[tuple[str, str, str], list[str]] = {}

    def _add(kind, key, to_addr, line, alert):
        g = groups.setdefault((kind, key), {"to": to_addr, "lines": [], "alert_keys": set()})
        if line not in g["lines"]:
            g["lines"].append(line)
        g["alert_keys"].add((alert["student_id"], alert["alert_type"]))

    for alert in email_pending:
        stu = db.get(User, alert["student_id"])
        desc = _describe(alert)
        if _email_enabled(db, stu.id):
            _add("student", stu.id, stu.email, f"{desc}", alert)
        for tid in _student_teacher_ids(db, stu):
            teacher = db.get(User, tid)
            if teacher and _email_enabled(db, tid):
                _add("teacher", tid, teacher.email, f"{stu.name}: {desc}", alert)
        for hid in _student_hod_ids(db, stu):
            hod = db.get(User, hid)
            if hod and _email_enabled(db, hid):
                _add("hod", hid, hod.email, f"{stu.name}: {desc}", alert)
        if stu.guardian_email and _student_wing(db, stu) == "junior":
            _add("guardian", stu.guardian_email, stu.guardian_email, f"{stu.name}: {desc}", alert)

    email_outcome: dict[tuple[str, str], bool] = {}
    for (kind, _key), g in groups.items():
        title = "Early-warning alert digest" if kind in ("teacher", "hod") else "Early-warning alert"
        text, page = _render_email(title, g["lines"])
        ok = False
        try:
            ok = _send_email(g["to"], f"{UNIVERSITY} — {title}", text, page)
        except Exception:
            ok = False
        if ok:
            summary["emails_sent"] += 1
        for akey in g["alert_keys"]:
            email_outcome[akey] = email_outcome.get(akey, False) or ok
            if ok:
                deliveries.setdefault(akey, []).append(kind)

    for alert in email_pending:
        stu = db.get(User, alert["student_id"])
        ok = email_outcome.get((alert["student_id"], alert["alert_type"]), False)
        detail = {**(alert["detail"] or {}), "recipients": deliveries.get((alert["student_id"], alert["alert_type"]), [])}
        db.add(AlertLog(
            institution_id=stu.institution_id, student_id=stu.id,
            alert_type=alert["alert_type"], period_key=period, channel="email",
            status="sent" if ok else "failed", detail=detail,
        ))
        summary["sent" if ok else "failed"] += 1
    db.commit()
    return summary
