"""Public auth routes + dev-only institution bootstrap (protect/remove later)."""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session
import base64
import hashlib
import hmac
import secrets
import struct
import time
from datetime import datetime, timedelta, timezone

from app.core.auth import create_token, get_current_user, hash_password, require_roles, verify_password
from app.core.database import get_db
from app.core.ratelimit import rate_limited
from app.services.audit import write_audit
from app.models.models import (
    Course,
    Department,
    Division,
    EmailVerificationToken,
    Institution,
    NotificationPref,
    PasswordResetToken,
    Semester,
    StudentEnrollment,
    User,
)

router = APIRouter()

# Token TTL: 1 hour
RESET_TOKEN_TTL_MINUTES = 60
# Email verification TTL: 24 hours
VERIFY_TOKEN_TTL_HOURS = 24


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _validate_password(password: str) -> None:
    """P9 policy: 8+ chars with letters and digits."""
    if len(password) < 8 or not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Password must be at least 8 characters and include letters and numbers",
        )


# --------------------------------------------------------------------------
# Phase 15F — TOTP (RFC 6238, SHA-1, 30s step, 6 digits). No extra dependency.
# --------------------------------------------------------------------------

def _totp_code(secret_b32: str, for_time: int | None = None, step: int = 30, digits: int = 6) -> str:
    key = base64.b32decode(secret_b32)
    counter = int((for_time if for_time is not None else time.time()) // step)
    digest = hmac.new(key, struct.pack(">Q", counter), "sha1").digest()
    offset = digest[-1] & 0x0F
    code = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(code % (10 ** digits)).zfill(digits)


def _verify_totp(secret_b32: str, code: str, window: int = 1) -> bool:
    code = code.strip().replace(" ", "")
    if not code.isdigit():
        return False
    now = int(time.time())
    for skew in range(-window, window + 1):
        if hmac.compare_digest(_totp_code(secret_b32, now + skew * 30), code):
            return True
    return False


def _me_payload(user: User, db: Session | None = None) -> dict:
    payload = {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "institution_id": user.institution_id,
        "email_verified": user.email_verified_at is not None,
        "onboarded_at": user.onboarded_at.isoformat() if user.onboarded_at else None,
        "avatar_url": user.avatar_url,
        "totp_enabled": user.totp_enabled,
        "is_active": user.is_active,
        "approval_status": getattr(user, "approval_status", "approved"),
        "roll_number": user.roll_number,
        "department_name": None,
        "programme_name": None,
        "division_name": None,
    }
    if db is not None:
        if user.department_id:
            dept = db.get(Department, user.department_id)
            if dept:
                payload["department_name"] = dept.name
        if user.role == "student":
            enr = (
                db.query(StudentEnrollment)
                .filter_by(user_id=user.id, institution_id=user.institution_id)
                .first()
            )
            if enr and enr.division_id:
                div = db.get(Division, enr.division_id)
                if div:
                    payload["division_name"] = div.name
                    sem = db.get(Semester, div.semester_id)
                    course = db.get(Course, sem.course_id) if sem else None
                    if course:
                        payload["programme_name"] = course.name
    return payload


def _prefs_payload(prefs: NotificationPref | None) -> dict:
    return {
        "email_enabled": prefs.email_enabled if prefs else True,
        "inapp_enabled": prefs.inapp_enabled if prefs else True,
        "eval_published": prefs.eval_published if prefs else True,
        "marks_entered": prefs.marks_entered if prefs else True,
        "assignment_created": prefs.assignment_created if prefs else True,
    }


class InstitutionIn(BaseModel):
    name: str
    domain: str | None = None


class RegisterIn(BaseModel):
    institution_id: str | None = None
    name: str
    email: str
    password: str
    role: str = "student"
    roll_number: str | None = None
    department_id: str | None = None


class LoginIn(BaseModel):
    email: str
    password: str
    role: str | None = None  # accepted for backward compatibility but ignored (single login form)
    totp_code: str | None = None  # Phase 15F: required when user has 2FA enabled


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str
    new_password: str


@router.post("/institutions", status_code=201)
def create_institution(
    body: InstitutionIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # TEMPORARY (Phase 8 tightens to admin-only): any logged-in user may
    # bootstrap an institution. Anonymous creation is forbidden — otherwise
    # anyone could mint tenants. `user` is intentionally unused beyond auth.
    _ = user
    inst = Institution(name=body.name, domain=body.domain)
    db.add(inst)
    db.commit()
    db.refresh(inst)
    return {"id": inst.id, "name": inst.name}


@router.get("/institutions")
def list_institutions(db: Session = Depends(get_db)):
    """Public list (single-institution deployment: seeded DMSM University)."""
    rows = db.query(Institution).order_by(Institution.name).all()
    return [{"id": i.id, "name": i.name} for i in rows]


# --------------------------------------------------------------------------
# Gap-fill: admin user management (list + deactivate/reactivate)
# --------------------------------------------------------------------------

admin_only = require_roles("admin")


@router.get("/users")
def list_users(
    role: str | None = None,
    q: str | None = None,
    include_inactive: bool = False,
    approval_status: str | None = None,
    user: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    """Admin-only, institution-scoped user directory with role + text filter."""
    query = db.query(User).filter(User.institution_id == user.institution_id)
    if role:
        query = query.filter(User.role == role)
    if approval_status:
        query = query.filter(User.approval_status == approval_status)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter((User.name.ilike(like)) | (User.email.ilike(like)))
    if not include_inactive:
        query = query.filter(User.is_active.is_(True))
    rows = query.order_by(User.name).all()
    return [
        {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "role": u.role,
            "is_active": u.is_active,
            "approval_status": getattr(u, "approval_status", "approved"),
            "guardian_email": getattr(u, "guardian_email", None),
            "department_id": u.department_id,
            "email_verified": u.email_verified_at is not None,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in rows
    ]


@router.get("/users/pending", summary="List accounts awaiting approval")
def list_pending_users(
    user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    """Pending registrations: admin sees all; a HOD sees only own-department instructors."""
    q = db.query(User).filter(
        User.institution_id == user.institution_id,
        User.approval_status == "pending",
    )
    if user.role == "hod":
        q = q.filter(User.role == "instructor", User.department_id == user.department_id)
    rows = q.order_by(User.created_at.asc()).all()
    return [
        {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "role": u.role,
            "approval_status": getattr(u, "approval_status", "approved"),
            "department_id": u.department_id,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in rows
    ]


class UserStatusIn(BaseModel):
    is_active: bool


@router.patch("/users/{user_id}/status")
def set_user_status(
    user_id: str,
    body: UserStatusIn,
    user: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    """Activate or soft-deactivate an account. Admins cannot change their own."""
    target = db.get(User, user_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(400, "You cannot change your own status")
    target.is_active = body.is_active
    write_audit(db, user, "user_activate" if body.is_active else "user_deactivate", "user", target.id, {"email": target.email})
    db.commit()
    return {"ok": True, "id": target.id, "is_active": target.is_active, "approval_status": getattr(target, "approval_status", "approved")}


class UserApprovalIn(BaseModel):
    approval_status: str  # approved | rejected
    reason: str | None = None  # required by UI when rejecting; stored in audit detail


@router.patch("/users/{user_id}/approval", summary="Approve or reject a pending registration")
def set_user_approval(
    user_id: str,
    body: UserApprovalIn,
    user: User = Depends(require_roles("admin", "hod")),
    db: Session = Depends(get_db),
):
    """Approve/reject a pending registration. Admin anywhere; HOD own-department instructors only."""
    if body.approval_status not in ("approved", "rejected"):
        raise HTTPException(400, "approval_status must be approved or rejected")
    target = db.get(User, user_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(400, "You cannot change your own approval status")
    if user.role == "hod" and (
        target.role != "instructor" or target.department_id != user.department_id
    ):
        raise HTTPException(403, "HODs can only review instructors in their own department")
    target.approval_status = body.approval_status
    _detail = {"email": target.email}
    if body.reason:
        _detail["reason"] = body.reason.strip()[:300]
    write_audit(db, user, "user_approve" if body.approval_status == "approved" else "user_reject", "user", target.id, _detail)
    db.commit()
    return {"ok": True, "id": target.id, "is_active": target.is_active, "approval_status": target.approval_status}


class UserRoleIn(BaseModel):
    role: str  # student | instructor | hod | admin | tp_officer


@router.patch("/users/{user_id}/role", summary="Change a user's role (admin, audited)")
def set_user_role(
    user_id: str,
    body: UserRoleIn,
    user: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    """Change role (audited). Admins cannot change their own role."""
    if body.role not in ("student", "instructor", "hod", "admin", "tp_officer"):
        raise HTTPException(400, "role must be student, instructor, hod, admin or tp_officer")
    target = db.get(User, user_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(400, "You cannot change your own role")
    previous = target.role
    target.role = body.role
    write_audit(db, user, "user_role_change", "user", target.id,
                {"email": target.email, "from": previous, "to": body.role})
    db.commit()
    return {"ok": True, "id": target.id, "role": target.role}


@router.post("/auth/register", status_code=201, summary="Register a new account")
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    rate_limited(request, "register", 60)
    _validate_password(body.password)
    if db.query(User).filter_by(email=body.email).first():
        raise HTTPException(400, "Email already registered")
    # Single-institution mode (DMSM University). Use the sole seeded institution.
    inst = db.get(Institution, body.institution_id) if body.institution_id else None
    if not inst:
        inst = db.query(Institution).filter_by(name="DMSM University").first()
    if not inst:
        inst = db.query(Institution).order_by(Institution.created_at.asc()).first()
    if not inst:
        raise HTTPException(400, "Institution is not configured. Run the seed script first.")
    # Public registration is student/instructor/HOD ONLY. "admin" is rejected.
    if body.role not in ("student", "instructor", "hod"):
        raise HTTPException(400, "Public registration allows student, instructor or hod only")
    pending = body.role in ("instructor", "hod")  # requires admin approval
    dept_id = body.department_id
    if dept_id:
        dept = db.get(Department, dept_id)
        if not dept or dept.institution_id != inst.id:
            raise HTTPException(400, "Unknown department_id")
    user = User(
        institution_id=inst.id,
        name=body.name,
        email=body.email,
        password_hash=hash_password(body.password),
        role=body.role,
        roll_number=body.roll_number,
        department_id=dept_id,
        is_active=True,
        approval_status="pending" if pending else "approved",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "pending_approval": pending,
        "approval_status": user.approval_status,
        "message": "Account pending admin approval." if pending else "Account created. Verify your email, then sign in.",
    }


@router.post("/auth/login", summary="Sign in")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    rate_limited(request, "login", 20, identity=(body.email or "").strip().lower())
    user = db.query(User).filter_by(email=body.email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bad email or password")
    # Optional role param is accepted for backward compatibility but ignored.
    _ = body.role
    # Approval/deactivation checks with specific messages.
    approval_status = getattr(user, "approval_status", "approved")
    if approval_status == "pending":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account is awaiting admin approval")
    if approval_status == "rejected":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your registration was rejected")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account has been deactivated")
    if user.totp_enabled:
        if not body.totp_code:
            return {"requires_2fa": True}
        if not user.totp_secret or not _verify_totp(user.totp_secret, body.totp_code):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bad email or password")
    return {
        "access_token": create_token(user.id, user.institution_id, user.role),
        "token_type": "bearer",
        "role": user.role,
        "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role},
    }


@router.get("/auth/me", summary="Current user profile (rich)")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _me_payload(user, db)


@router.post("/auth/forgot-password", summary="Request a password reset")
def forgot_password(body: ForgotPasswordIn, request: Request, db: Session = Depends(get_db)):
    rate_limited(request, "forgot", 10, identity=(body.email or "").strip().lower())
    """Generate a password reset token and (in real deployment) email it.
    Always returns 200 to avoid user enumeration."""
    user = db.query(User).filter_by(email=body.email).first()
    if not user:
        return {"ok": True}

    # Invalidate any existing unused tokens for this user
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ).update({PasswordResetToken.used_at: datetime.now(timezone.utc)})

    # Generate a secure random token (URL-safe, ~32 chars)
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=RESET_TOKEN_TTL_MINUTES)

    reset_token = PasswordResetToken(
        institution_id=user.institution_id,
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    db.add(reset_token)
    db.commit()

    # TODO: send email with raw_token via notification_service or dedicated email service
    # For now, return the token in dev (remove in production)
    return {"ok": True, "dev_token": raw_token, "expires_in_minutes": RESET_TOKEN_TTL_MINUTES}


@router.post("/auth/reset-password")
def reset_password(body: ResetPasswordIn, db: Session = Depends(get_db)):
    """Validate token and update password."""
    token_hash = _hash_token(body.token)
    reset_token = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > datetime.now(timezone.utc),
        )
        .first()
    )
    if not reset_token:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired reset token")

    _validate_password(body.new_password)

    user = db.get(User, reset_token.user_id)
    if not user:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "User not found")

    user.password_hash = hash_password(body.new_password)
    reset_token.used_at = datetime.now(timezone.utc)
    db.commit()

    return {"ok": True, "message": "Password has been reset"}


# --------------------------------------------------------------------------
# Phase 15B — Email verification
# --------------------------------------------------------------------------

@router.post("/auth/send-verification")
def send_verification(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Issue a verification token for the logged-in user (dev returns token)."""
    if user.email_verified_at is not None:
        return {"ok": True, "already_verified": True}

    # Invalidate any existing unused tokens for this user.
    db.query(EmailVerificationToken).filter(
        EmailVerificationToken.user_id == user.id,
        EmailVerificationToken.used_at.is_(None),
    ).update({EmailVerificationToken.used_at: datetime.now(timezone.utc)})

    raw_token = secrets.token_urlsafe(32)
    db.add(EmailVerificationToken(
        institution_id=user.institution_id,
        user_id=user.id,
        token_hash=_hash_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=VERIFY_TOKEN_TTL_HOURS),
    ))
    db.commit()

    # TODO: send email with raw_token via notification_service or email service.
    return {"ok": True, "dev_token": raw_token, "expires_in_hours": VERIFY_TOKEN_TTL_HOURS}


@router.get("/auth/verify-email/{token}")
def verify_email(token: str, db: Session = Depends(get_db)):
    """Validate a verification token and mark the user's email verified."""
    row = (
        db.query(EmailVerificationToken)
        .filter(
            EmailVerificationToken.token_hash == _hash_token(token),
            EmailVerificationToken.used_at.is_(None),
            EmailVerificationToken.expires_at > datetime.now(timezone.utc),
        )
        .first()
    )
    if not row:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired verification link")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "User not found")
    user.email_verified_at = datetime.now(timezone.utc)
    row.used_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "email": user.email}


# --------------------------------------------------------------------------
# Phase 15E — Onboarding completion
# --------------------------------------------------------------------------

class OnboardingCompleteIn(BaseModel):
    division_id: str | None = None
    notifications_enabled: bool = True
    email_enabled: bool = True


@router.post("/auth/onboarding/complete")
def onboarding_complete(
    body: OnboardingCompleteIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Finish the first-login wizard: optional division enrolment (students),
    notification opt-in, and the onboarded_at stamp."""
    if body.division_id and user.role == "student":
        div = db.get(Division, body.division_id)
        sem = db.get(Semester, div.semester_id) if div else None
        course = db.get(Course, sem.course_id) if sem else None
        if not div or not sem or not course or course.institution_id != user.institution_id:
            raise HTTPException(404, "Division not found")
        existing = (
            db.query(StudentEnrollment)
            .filter_by(user_id=user.id, semester_id=div.semester_id)
            .first()
        )
        if existing:
            existing.division_id = div.id
        else:
            db.add(StudentEnrollment(
                institution_id=user.institution_id,
                user_id=user.id,
                semester_id=div.semester_id,
                division_id=div.id,
            ))

    prefs = db.query(NotificationPref).filter_by(user_id=user.id).first()
    if not prefs:
        prefs = NotificationPref(institution_id=user.institution_id, user_id=user.id)
        db.add(prefs)
    prefs.inapp_enabled = body.notifications_enabled
    prefs.email_enabled = body.email_enabled

    user.onboarded_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "onboarded_at": user.onboarded_at.isoformat()}


# --------------------------------------------------------------------------
# Phase 15F — Profile / security / danger zone
# --------------------------------------------------------------------------

class UpdateMeIn(BaseModel):
    name: str | None = None
    avatar_url: str | None = None


@router.patch("/auth/me")
def update_me(
    body: UpdateMeIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.name is not None:
        name = body.name.strip()
        if not name or len(name) > 200:
            raise HTTPException(400, "Name must be 1-200 characters")
        user.name = name
    if body.avatar_url is not None:
        a = body.avatar_url.strip()
        if a == "":
            user.avatar_url = None
        else:
            if not a.startswith("data:image/") or len(a) > 3_000_000:
                raise HTTPException(400, "Avatar must be an image data-URL under ~2MB")
            user.avatar_url = a
    db.commit()
    return _me_payload(user, db)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str


@router.post("/auth/change-password")
def change_password(
    body: ChangePasswordIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Current password is incorrect")
    _validate_password(body.new_password)
    user.password_hash = hash_password(body.new_password)
    db.commit()
    return {"ok": True}


@router.delete("/auth/me")
def delete_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Soft-delete the account: login/auth stop working, data stays for audit."""
    user.is_active = False
    now = datetime.now(timezone.utc)
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ).update({PasswordResetToken.used_at: now})
    db.query(EmailVerificationToken).filter(
        EmailVerificationToken.user_id == user.id,
        EmailVerificationToken.used_at.is_(None),
    ).update({EmailVerificationToken.used_at: now})
    db.commit()
    return {"ok": True}


class TwoFAVerifyIn(BaseModel):
    code: str


class TwoFADisableIn(BaseModel):
    password: str


@router.post("/auth/2fa/setup")
def twofa_setup(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Generate a TOTP secret. Not enforced until /2fa/verify succeeds."""
    secret = base64.b32encode(secrets.token_bytes(20)).decode()
    user.totp_secret = secret
    user.totp_enabled = False
    db.commit()
    uri = f"otpauth://totp/GradeForge:{user.email}?secret={secret}&issuer=GradeForge"
    return {"secret": secret, "otpauth_uri": uri}


@router.post("/auth/2fa/verify")
def twofa_verify(
    body: TwoFAVerifyIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not user.totp_secret:
        raise HTTPException(400, "Run 2FA setup first")
    if not _verify_totp(user.totp_secret, body.code):
        raise HTTPException(400, "Invalid code")
    user.totp_enabled = True
    db.commit()
    return {"ok": True, "enabled": True}


@router.post("/auth/2fa/disable")
def twofa_disable(
    body: TwoFADisableIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Password is incorrect")
    user.totp_secret = None
    user.totp_enabled = False
    db.commit()
    return {"ok": True, "enabled": False}


# --------------------------------------------------------------------------
# Phase 15F — Notification preferences
# --------------------------------------------------------------------------

class PrefsIn(BaseModel):
    email_enabled: bool | None = None
    inapp_enabled: bool | None = None
    eval_published: bool | None = None
    marks_entered: bool | None = None
    assignment_created: bool | None = None


@router.get("/account/preferences")
def get_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prefs = db.query(NotificationPref).filter_by(user_id=user.id).first()
    return _prefs_payload(prefs)


@router.put("/account/preferences")
def put_preferences(
    body: PrefsIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = db.query(NotificationPref).filter_by(user_id=user.id).first()
    if not prefs:
        prefs = NotificationPref(institution_id=user.institution_id, user_id=user.id)
        db.add(prefs)
    for field in ("email_enabled", "inapp_enabled", "eval_published", "marks_entered", "assignment_created"):
        value = getattr(body, field)
        if value is not None:
            setattr(prefs, field, value)
    db.commit()
    return _prefs_payload(prefs)
