"""Phase 1 tables + Phase 3 rubrics. Generic column types only -> SQLite and Postgres."""
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Institution(Base):
    __tablename__ = "institutions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(200))
    domain: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    role: Mapped[str] = mapped_column(String(20), default="student")
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    password_hash: Mapped[str] = mapped_column(String(255))
    # Phase 9: institute-hierarchy links (nullable — set by admin/HOD provisioning)
    department_id: Mapped[str | None] = mapped_column(
        ForeignKey("departments.id"), nullable=True, index=True, default=None
    )
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True, default=None)
    roll_number: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    # P4: guardian email for early-warning alerts (junior wing)
    guardian_email: Mapped[str | None] = mapped_column(String(320), nullable=True, default=None)
    # Phase 15B: email verification timestamp (null = unverified)
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    # Phase 15E: onboarding completion timestamp (null = first login, show wizard)
    onboarded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    # Phase 15F: TOTP 2FA (base32 secret; enabled only after code verification)
    totp_secret: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    # Phase 15F: soft delete — login/auth reject inactive accounts
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # P0: explicit approval workflow (pending|approved|rejected). is_active remains deactivation flag.
    approval_status: Mapped[str] = mapped_column(String(20), default="approved")
    # Phase 15F: avatar stored as data-URL (local-first, no object storage)
    avatar_url: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Assignment(Base):
    __tablename__ = "assignments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(300))
    rubric_id: Mapped[str | None] = mapped_column(
        ForeignKey("rubrics.id"), nullable=True, default=None
    )  # attached in Phase 3; submissions graded against this rubric's version
    due_date: Mapped[datetime | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Submission(Base):
    __tablename__ = "submissions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    assignment_id: Mapped[str] = mapped_column(ForeignKey("assignments.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    file_path: Mapped[str] = mapped_column(String(500))
    original_filename: Mapped[str | None] = mapped_column(String(300), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="QUEUED", index=True)
    submitted_at: Mapped[datetime] = mapped_column(default=_now)


class Rubric(Base):
    __tablename__ = "rubrics"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(300))
    assignment_type: Mapped[str] = mapped_column(String(20), default="essay")
    version: Mapped[int] = mapped_column(default=1)  # evaluations pin this version
    created_at: Mapped[datetime] = mapped_column(default=_now)


class RubricCriterion(Base):
    __tablename__ = "rubric_criteria"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    rubric_id: Mapped[str] = mapped_column(ForeignKey("rubrics.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    weight: Mapped[float] = mapped_column()  # percent; all criteria must sum to 100
    max_score: Mapped[float] = mapped_column()
    description: Mapped[str] = mapped_column()
    # SentenceTransformer vector (768 floats) for Phase 4 RAG; JSON keeps it
    # portable across SQLite and Postgres (pgvector replaces it after migration).
    description_embedding: Mapped[list | None] = mapped_column(JSON, nullable=True, default=None)


class DocChunk(Base):
    __tablename__ = "doc_chunks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    submission_id: Mapped[str] = mapped_column(ForeignKey("submissions.id"), index=True)
    chunk_index: Mapped[int] = mapped_column(Integer)
    chunk_text: Mapped[str] = mapped_column(Text)
    token_count: Mapped[int] = mapped_column(Integer)


class ChunkEmbedding(Base):
    __tablename__ = "chunk_embeddings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    chunk_id: Mapped[str] = mapped_column(ForeignKey("doc_chunks.id"), unique=True)
    embedding: Mapped[list] = mapped_column(JSON)  # 768 floats; pgvector later


class Evaluation(Base):
    __tablename__ = "evaluations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    submission_id: Mapped[str] = mapped_column(ForeignKey("submissions.id"), unique=True)
    rubric_id: Mapped[str] = mapped_column(ForeignKey("rubrics.id"))
    rubric_version: Mapped[int] = mapped_column(Integer)  # pinned at eval time
    status: Mapped[str] = mapped_column(String(20), default="PROCESSING", index=True)
    final_score: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    consistency_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    final_feedback: Mapped[list | None] = mapped_column(JSON, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class EvaluationRun(Base):
    __tablename__ = "evaluation_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    evaluation_id: Mapped[str] = mapped_column(ForeignKey("evaluations.id"), index=True)
    run_number: Mapped[int] = mapped_column(Integer)  # 1 or 2
    temperature: Mapped[float] = mapped_column(Float)
    model: Mapped[str] = mapped_column(String(100))


class FeedbackItem(Base):
    __tablename__ = "feedback_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    evaluation_run_id: Mapped[str] = mapped_column(ForeignKey("evaluation_runs.id"), index=True)
    criteria_id: Mapped[str] = mapped_column(String(36), index=True)  # RubricCriterion.id
    score: Mapped[float] = mapped_column(Float)
    justification: Mapped[str] = mapped_column(Text)
    rag_sources: Mapped[list | None] = mapped_column(JSON, nullable=True, default=None)


class HumanReview(Base):
    __tablename__ = "human_reviews"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    evaluation_id: Mapped[str] = mapped_column(ForeignKey("evaluations.id"), index=True)
    instructor_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    criteria_id: Mapped[str] = mapped_column(String(36), index=True)
    action: Mapped[str] = mapped_column(String(20))  # ACCEPT, EDIT, REJECT
    edited_score: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    reviewed_at: Mapped[datetime] = mapped_column(default=_now)


# --------------------------------------------------------------------------
# Phase 9 — Institute Hierarchy (departments -> courses -> semesters ->
# divisions/subjects, teacher assignments, student enrollments)
# --------------------------------------------------------------------------


class Department(Base):
    __tablename__ = "departments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    code: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Course(Base):
    __tablename__ = "courses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    department_id: Mapped[str | None] = mapped_column(
        ForeignKey("departments.id"), nullable=True, index=True, default=None
    )
    name: Mapped[str] = mapped_column(String(300))
    code: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    duration_years: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    wing: Mapped[str] = mapped_column(String(20), nullable=False, default="ug")  # junior|ug|pg
    term_type: Mapped[str] = mapped_column(String(20), default="semester")  # annual|semester
    created_at: Mapped[datetime] = mapped_column(default=_now)


class AcademicYear(Base):
    __tablename__ = "academic_years"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    start_date: Mapped[datetime | None] = mapped_column(Date, nullable=True, default=None)
    end_date: Mapped[datetime | None] = mapped_column(Date, nullable=True, default=None)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Semester(Base):
    __tablename__ = "semesters"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    academic_year_id: Mapped[str] = mapped_column(ForeignKey("academic_years.id"), index=True)
    course_id: Mapped[str] = mapped_column(ForeignKey("courses.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    number: Mapped[int] = mapped_column(Integer)
    start_date: Mapped[datetime | None] = mapped_column(Date, nullable=True, default=None)
    end_date: Mapped[datetime | None] = mapped_column(Date, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Division(Base):
    __tablename__ = "divisions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    semester_id: Mapped[str] = mapped_column(ForeignKey("semesters.id"), index=True)
    name: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    semester_id: Mapped[str] = mapped_column(ForeignKey("semesters.id"), index=True)
    department_id: Mapped[str | None] = mapped_column(
        ForeignKey("departments.id"), nullable=True, index=True, default=None
    )
    name: Mapped[str] = mapped_column(String(200))
    code: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    credits: Mapped[int] = mapped_column(Integer, default=4)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class TeacherSubject(Base):
    __tablename__ = "teacher_subjects"
    __table_args__ = (
        UniqueConstraint("subject_id", "division_id", name="uq_teacher_subject_division"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    subject_id: Mapped[str] = mapped_column(ForeignKey("subjects.id"), index=True)
    division_id: Mapped[str] = mapped_column(ForeignKey("divisions.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class StudentEnrollment(Base):
    __tablename__ = "student_enrollments"
    __table_args__ = (
        UniqueConstraint("user_id", "semester_id", name="uq_student_semester"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    semester_id: Mapped[str] = mapped_column(ForeignKey("semesters.id"), index=True)
    division_id: Mapped[str | None] = mapped_column(
        ForeignKey("divisions.id"), nullable=True, index=True, default=None
    )
    roll_number: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    enrolled_at: Mapped[datetime] = mapped_column(default=_now)


class AttendanceSession(Base):
    """Phase 10: one class meeting's attendance window.

    Lifecycle: created (inactive) -> start() generates a 6-char key, stores only
    its SHA-256 hash, activates for `validity_minutes` -> students mark with the
    key -> expires/closed. One session per (subject, division, date, type).
    """

    __tablename__ = "attendance_sessions"
    __table_args__ = (
        UniqueConstraint(
            "subject_id",
            "division_id",
            "session_date",
            "session_type",
            name="uq_attendance_session_per_class_day",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    subject_id: Mapped[str] = mapped_column(ForeignKey("subjects.id"), index=True)
    division_id: Mapped[str] = mapped_column(ForeignKey("divisions.id"), index=True)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    session_type: Mapped[str] = mapped_column(String(10), default="ENTRY")  # ENTRY/EXIT
    session_date: Mapped[date] = mapped_column(Date, index=True)
    key_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    validity_minutes: Mapped[int] = mapped_column(Integer, default=2)
    # Timezone-aware: expiry comparisons must survive a DB round-trip.
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    mode: Mapped[str] = mapped_column(String(10), default="both")  # P2: key|qr|both
    created_at: Mapped[datetime] = mapped_column(default=_now)


class AttendanceRecord(Base):
    """Phase 10: one user's mark for one session. UNIQUE(session, user)."""

    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("session_id", "user_id", name="uq_attendance_record_session_user"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("attendance_sessions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(10), default="PRESENT")  # PRESENT/ABSENT
    marked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    device_info: Mapped[str | None] = mapped_column(String(200), nullable=True, default=None)
    method: Mapped[str] = mapped_column(String(10), default="key")  # P2: key|qr|manual
    device_hash: Mapped[str | None] = mapped_column(String(128), nullable=True, default=None)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)  # audit note for manual marks


class MarkComponent(Base):
    """Phase 11: teacher-configured mark head for one subject, e.g. MST-1
    (max 30, weight 20%) or End-Sem (max 70, weight 60%)."""

    __tablename__ = "mark_components"
    __table_args__ = (
        UniqueConstraint("subject_id", "name", name="uq_mark_component_subject_name"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    subject_id: Mapped[str] = mapped_column(ForeignKey("subjects.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    max_marks: Mapped[float] = mapped_column(Float)
    weight_pct: Mapped[float] = mapped_column(Float, default=0.0)
    component_type: Mapped[str] = mapped_column(String(50), default="OTHER")
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Mark(Base):
    """Phase 11: one student's marks in one component. UNIQUE(component, user)
    — re-entry updates the row, never duplicates. marks_obtained <= max_marks
    is enforced in the API; the CHECK is defence in depth."""

    __tablename__ = "marks"
    __table_args__ = (
        UniqueConstraint("component_id", "user_id", name="uq_mark_component_user"),
        CheckConstraint("marks_obtained >= 0", name="ck_marks_obtained_nonneg"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    component_id: Mapped[str] = mapped_column(ForeignKey("mark_components.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    marks_obtained: Mapped[float] = mapped_column(Float)
    recorded_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)


class MarkChangelog(Base):
    """Phase 11: audit trail — one row per create/update/delete of a Mark."""

    __tablename__ = "mark_changelog"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    mark_id: Mapped[str] = mapped_column(ForeignKey("marks.id"), index=True)
    action: Mapped[str] = mapped_column(String(10))  # CREATE/UPDATE/DELETE
    old_value: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    new_value: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    changed_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)  # required when editing published marks (P1)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class ResultPublication(Base):
    """P1: one row per published subject+division. Students only see published marks."""

    __tablename__ = "result_publications"
    __table_args__ = (
        UniqueConstraint("subject_id", "division_id", name="uq_result_publication_subject_division"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    subject_id: Mapped[str] = mapped_column(ForeignKey("subjects.id"), index=True)
    division_id: Mapped[str] = mapped_column(ForeignKey("divisions.id"), index=True)
    published_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    published_at: Mapped[datetime] = mapped_column(default=_now)


class IssuedDocument(Base):
    """P3: issued PDF documents with a public verification code (reused by P6 certificates)."""

    __tablename__ = "issued_documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    doc_type: Mapped[str] = mapped_column(String(30), default="progress_report", index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    issued_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    issued_at: Mapped[datetime] = mapped_column(default=_now)
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    meta: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)


class AlertLog(Base):
    """P4: early-warning alert audit log. Unique per student/type/ISO-week/channel."""

    __tablename__ = "alert_log"
    __table_args__ = (
        UniqueConstraint("student_id", "alert_type", "period_key", "channel", name="uq_alert_log_student_type_period_channel"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    alert_type: Mapped[str] = mapped_column(String(30), index=True)
    period_key: Mapped[str] = mapped_column(String(16), index=True)
    channel: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(12), default="sent")
    detail: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Company(Base):
    """P5: placement recruiter."""

    __tablename__ = "companies"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    website: Mapped[str | None] = mapped_column(String(300), nullable=True, default=None)
    sector: Mapped[str | None] = mapped_column(String(100), nullable=True, default=None)
    contact_name: Mapped[str | None] = mapped_column(String(200), nullable=True, default=None)
    contact_email: Mapped[str | None] = mapped_column(String(320), nullable=True, default=None)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class PlacementProfile(Base):
    """P5: one placement profile per student."""

    __tablename__ = "placement_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    resume_path: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    skills: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    linkedin_url: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    preferred_roles: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    status: Mapped[str] = mapped_column(String(20), default="not_registered")
    registered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)


class PlacementDrive(Base):
    """P5: a company hiring drive with JSON eligibility criteria."""

    __tablename__ = "placement_drives"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    title: Mapped[str] = mapped_column(String(300))
    job_role: Mapped[str | None] = mapped_column(String(200), nullable=True, default=None)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True, default=None)
    package_min_lpa: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    package_max_lpa: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    description: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    drive_date: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)
    apply_deadline: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)
    status: Mapped[str] = mapped_column(String(20), default="draft", index=True)
    criteria: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)


class DriveApplication(Base):
    """P5: one student's application to one drive (unique per pair)."""

    __tablename__ = "drive_applications"
    __table_args__ = (
        UniqueConstraint("drive_id", "student_id", name="uq_drive_application_drive_student"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    drive_id: Mapped[str] = mapped_column(ForeignKey("placement_drives.id"), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(24), default="applied", index=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    updated_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)


class Placement(Base):
    """P5: a recorded placement offer for an application."""

    __tablename__ = "placements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    application_id: Mapped[str] = mapped_column(ForeignKey("drive_applications.id"), unique=True, index=True)
    package_lpa: Mapped[float] = mapped_column(Float)
    offer_date: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)
    joined: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class ServiceType(Base):
    """P6: admin-managed certificate/request types."""

    __tablename__ = "service_types"
    __table_args__ = (
        UniqueConstraint("institution_id", "code", name="uq_service_type_inst_code"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    code: Mapped[str] = mapped_column(String(50))
    requires_hod: Mapped[bool] = mapped_column(Boolean, default=True)
    sla_days: Mapped[int] = mapped_column(Integer, default=3)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    template_key: Mapped[str | None] = mapped_column(String(100), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class ServiceRequest(Base):
    """P6: a student's certificate/service request with HOD->admin approval stages."""

    __tablename__ = "service_requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    type_id: Mapped[str] = mapped_column(ForeignKey("service_types.id"), index=True)
    purpose: Mapped[str] = mapped_column(Text)
    details: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    status: Mapped[str] = mapped_column(String(20), default="submitted", index=True)
    current_stage: Mapped[str] = mapped_column(String(10), default="admin")
    sla_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    issued_document_id: Mapped[str | None] = mapped_column(ForeignKey("issued_documents.id"), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class ServiceRequestEvent(Base):
    """P6: timeline row for every request action."""

    __tablename__ = "service_request_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    request_id: Mapped[str] = mapped_column(ForeignKey("service_requests.id"), index=True)
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String(30))
    remark: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class StudentDocument(Base):
    """P6: a document uploaded by a student for HOD/admin verification."""

    __tablename__ = "student_documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    doc_type: Mapped[str] = mapped_column(String(20), default="other")
    file_path: Mapped[str] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(20), default="uploaded", index=True)
    remark: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    verified_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, default=None)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class TicketCategory(Base):
    """P7: helpdesk category with default assignee role + per-priority SLA hours (JSON)."""

    __tablename__ = "ticket_categories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    default_assignee_role: Mapped[str] = mapped_column(String(20), default="admin")  # admin|hod|tp_officer
    sla_hours: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)  # {"urgent":4,"high":8,"normal":24,"low":72}
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Ticket(Base):
    """P7: helpdesk ticket."""

    __tablename__ = "tickets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    requester_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[str] = mapped_column(ForeignKey("ticket_categories.id"), index=True)
    subject: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(String(12), default="normal", index=True)  # low|normal|high|urgent
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)  # open|assigned|in_progress|waiting|resolved|closed|reopened
    assignee_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, default=None, index=True)
    sla_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    first_response_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    attachment_path: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)


class TicketComment(Base):
    """P7: ticket thread comment; internal notes are staff-only."""

    __tablename__ = "ticket_comments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    ticket_id: Mapped[str] = mapped_column(ForeignKey("tickets.id"), index=True)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    body: Mapped[str] = mapped_column(Text)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class TicketEvent(Base):
    """P7: ticket timeline/audit row."""

    __tablename__ = "ticket_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    ticket_id: Mapped[str] = mapped_column(ForeignKey("tickets.id"), index=True)
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String(30))
    from_value: Mapped[str | None] = mapped_column(String(100), nullable=True, default=None)
    to_value: Mapped[str | None] = mapped_column(String(100), nullable=True, default=None)
    remark: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class AuditLog(Base):
    """P8/P9: security audit trail (actor, action, target). Written via services.audit.write_audit."""

    __tablename__ = "audit_log"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(
        ForeignKey("institutions.id", ondelete="CASCADE"), index=True
    )
    # Nullable + SET NULL so the audit trail survives hard-deletion of an actor account.
    actor_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    action: Mapped[str] = mapped_column(String(40), index=True)
    target_type: Mapped[str] = mapped_column(String(40), index=True)
    target_id: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None, index=True)
    detail: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class Notification(Base):
    """Phase 12: per-user inbox. Types: INFO/ASSIGNMENT/MARKS/EVAL_PUBLISHED/
    EVAL_FLAGGED. Written by notification_service.notify() from triggers."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text, default="")
    type: Mapped[str] = mapped_column(String(30), default="INFO")
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    link: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


# --------------------------------------------------------------------------
# Phase 15A — Password Reset Tokens
# --------------------------------------------------------------------------


# --------------------------------------------------------------------------
# Phase 15B/15E/15F — Email verification, notification prefs
# --------------------------------------------------------------------------


class EmailVerificationToken(Base):
    """Single-use token for email verification. 24h TTL, dev_token in dev."""

    __tablename__ = "email_verification_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), index=True)  # SHA-256
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class NotificationPref(Base):
    """Phase 15F: per-user notification preferences. Absent row == all True."""

    __tablename__ = "notification_prefs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    email_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    inapp_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    eval_published: Mapped[bool] = mapped_column(Boolean, default=True)
    marks_entered: Mapped[bool] = mapped_column(Boolean, default=True)
    assignment_created: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)


class NewsletterSubscriber(Base):
    """UI-1: public footer newsletter signup (unique email, one-click unsubscribe token)."""

    __tablename__ = "newsletter_subscribers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    unsubscribe_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    is_subscribed: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class ContactMessage(Base):
    """UI-1+: public contact-form submissions (admin triage list)."""

    __tablename__ = "contact_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str] = mapped_column(String(320), index=True)
    role: Mapped[str] = mapped_column(String(30), default="Other")
    subject: Mapped[str] = mapped_column(String(300))
    message: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="new", index=True)
    created_at: Mapped[datetime] = mapped_column(default=_now)


class PasswordResetToken(Base):
    """Single-use token for password reset. Expires after use or TTL."""

    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    institution_id: Mapped[str] = mapped_column(ForeignKey("institutions.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), index=True)  # SHA-256
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(default=_now)

