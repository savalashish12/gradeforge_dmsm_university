"""Institute hierarchy routes (Phase 9).

Chain: Department → Course → Semester → {Division, Subject} and
junctions TeacherSubject (teacher→subject→division) + StudentEnrollment
(student→semester→division + roll number).

Access model:
- admin   : full CRUD on everything in their institution.
- hod     : manages their own department (users.department_id); cannot touch
            another department. If department_id is unset, unrestricted.
- instructor/student : read-only on institution data (they act through
  teacher_subjects / student_enrollments in later phases).

Every query is scoped to the caller's institution_id.
"""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_roles
from app.core.database import get_db
from app.models.models import (
    AcademicYear,
    Course,
    Department,
    Division,
    Semester,
    StudentEnrollment,
    Subject,
    TeacherSubject,
    User,
)

router = APIRouter(prefix="/institute", tags=["institute"])

admin_hod = require_roles("admin", "hod")

# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------


def _owned_department(db: Session, dept_id: str, user: User) -> Department:
    """Department scoped by institution + HOD department scope."""
    d = db.get(Department, dept_id)
    if not d:
        raise HTTPException(404, "Department not found")
    if d.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    if user.role == "hod" and user.department_id and user.department_id != d.id:
        raise HTTPException(403, "HOD cannot manage another department")
    return d


def _owned_course(db: Session, course_id: str, user: User) -> Course:
    c = db.get(Course, course_id)
    if not c:
        raise HTTPException(404, "Course not found")
    if c.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    if user.role == "hod" and user.department_id and c.department_id != user.department_id:
        raise HTTPException(403, "HOD cannot manage this course")
    return c


def _course_of_semester(db: Session, semester_id: str, user: User) -> Course:
    """Resolve + scope a semester via its course (subjects/divisions hang here)."""
    sem = db.get(Semester, semester_id)
    if not sem:
        raise HTTPException(404, "Semester not found")
    return _owned_course(db, sem.course_id, user)


def _scoped_row(db: Session, model, row_id: str, user: User):
    """Row that itself carries institution_id."""
    row = db.get(model, row_id)
    if not row:
        raise HTTPException(404, "Not found")
    if row.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    return row


def _resolve_department(db: Session, dept_id: str | None, user: User) -> Department | None:
    """Validate/create-time department reference; HODs fall back to their own."""
    if dept_id:
        return _owned_department(db, dept_id, user)
    if user.role == "hod" and user.department_id:
        return db.get(Department, user.department_id)
    return None


# ---------------------------------------------------------------------------
# departments
# ---------------------------------------------------------------------------


class DepartmentIn(BaseModel):
    name: str
    code: str | None = None


@router.post("/departments", status_code=201)
def create_department(body: DepartmentIn, user: User = Depends(admin_hod), db: Session = Depends(get_db)):
    d = Department(institution_id=user.institution_id, name=body.name, code=body.code)
    db.add(d)
    db.commit()
    db.refresh(d)
    return {"id": d.id, "name": d.name, "code": d.code}


@router.get("/departments")
def list_departments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Department).filter(Department.institution_id == user.institution_id)
    if user.role == "hod" and user.department_id:
        q = q.filter(Department.id == user.department_id)
    rows = q.order_by(Department.name).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "code": d.code,
            "course_count": db.query(Course).filter_by(department_id=d.id).count(),
        }
        for d in rows
    ]


@router.get("/departments/{department_id}")
def get_department(department_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = _owned_department(db, department_id, user)
    courses = (
        db.query(Course)
        .filter_by(institution_id=user.institution_id, department_id=d.id)
        .order_by(Course.name)
        .all()
    )
    return {
        "id": d.id,
        "name": d.name,
        "code": d.code,
        "courses": [{"id": c.id, "name": c.name, "code": c.code} for c in courses],
    }


@router.put("/departments/{department_id}")
def update_department(
    department_id: str,
    body: DepartmentIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    d = _owned_department(db, department_id, user)
    d.name = body.name
    d.code = body.code
    db.commit()
    db.refresh(d)
    return {"id": d.id, "name": d.name, "code": d.code}


@router.delete("/departments/{department_id}", status_code=204)
def delete_department(
    department_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    d = _owned_department(db, department_id, user)
    db.delete(d)
    db.commit()


# ---------------------------------------------------------------------------
# courses
# ---------------------------------------------------------------------------


class CourseIn(BaseModel):
    name: str
    code: str | None = None
    department_id: str | None = None
    duration_years: int | None = None
    wing: str | None = None      # junior | ug | pg
    term_type: str = "semester"  # annual | semester


@router.post("/courses", status_code=201)
def create_course(body: CourseIn, user: User = Depends(admin_hod), db: Session = Depends(get_db)):
    dep = _resolve_department(db, body.department_id, user)
    wing = (body.wing or None)
    if wing: wing = wing.lower().strip()
    if wing and wing not in ("junior","ug","pg"):
        raise HTTPException(400, "wing must be junior, ug, or pg")
    term_type = (body.term_type or "semester").lower().strip()
    if term_type not in ("annual","semester"):
        raise HTTPException(400, "term_type must be annual or semester")
    c = Course(
        institution_id=user.institution_id,
        department_id=dep.id if dep else None,
        name=body.name,
        code=body.code,
        duration_years=body.duration_years,
        wing=wing,
        term_type=term_type,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return {"id": c.id, "name": c.name, "code": c.code, "department_id": c.department_id, "wing": c.wing, "term_type": c.term_type}


@router.get("/courses")
def list_courses(
    department_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Course).filter(Course.institution_id == user.institution_id)
    if department_id:
        q = q.filter(Course.department_id == department_id)
    if user.role == "hod" and user.department_id:
        q = q.filter(Course.department_id == user.department_id)
    rows = q.order_by(Course.name).all()
    dept_ids = {c.department_id for c in rows if c.department_id}
    depts = {d.id: d.name for d in db.query(Department).filter(Department.id.in_(dept_ids)).all()} if dept_ids else {}
    return [
        {
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "department_id": c.department_id,
            "department_name": depts.get(c.department_id),
            "duration_years": c.duration_years,
            "wing": c.wing,
            "term_type": c.term_type,
        }
        for c in rows
    ]


@router.get("/courses/{course_id}")
def get_course(course_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = _owned_course(db, course_id, user)
    semesters = (
        db.query(Semester)
        .filter_by(course_id=c.id)
        .order_by(Semester.number)
        .all()
    )
    return {
        "id": c.id,
        "name": c.name,
        "code": c.code,
        "department_id": c.department_id,
        "duration_years": c.duration_years,
        "wing": c.wing,
        "term_type": c.term_type,
        "semesters": [
            {"id": s.id, "name": s.name, "number": s.number} for s in semesters
        ],
    }


@router.put("/courses/{course_id}")
def update_course(
    course_id: str,
    body: CourseIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    c = _owned_course(db, course_id, user)
    dep = _resolve_department(db, body.department_id, user)
    wing = (body.wing or None)
    if wing: wing = wing.lower().strip()
    if wing and wing not in ("junior","ug","pg"):
        raise HTTPException(400, "wing must be junior, ug, or pg")
    term_type = (body.term_type or "semester").lower().strip()
    if term_type not in ("annual","semester"):
        raise HTTPException(400, "term_type must be annual or semester")
    c.name = body.name
    c.code = body.code
    c.duration_years = body.duration_years
    c.department_id = dep.id if dep else None
    c.wing = wing
    c.term_type = term_type
    db.commit()
    db.refresh(c)
    return {"id": c.id, "name": c.name, "code": c.code, "department_id": c.department_id, "wing": c.wing, "term_type": c.term_type}


@router.delete("/courses/{course_id}", status_code=204)
def delete_course(course_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)):
    c = _owned_course(db, course_id, user)
    db.delete(c)
    db.commit()


# ---------------------------------------------------------------------------
# academic years
# ---------------------------------------------------------------------------


class AcademicYearIn(BaseModel):
    name: str
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool = False


@router.post("/academic-years", status_code=201)
def create_academic_year(
    body: AcademicYearIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    if body.is_current:
        db.query(AcademicYear).filter_by(institution_id=user.institution_id).update(
            {"is_current": False}
        )
    y = AcademicYear(
        institution_id=user.institution_id,
        name=body.name,
        start_date=body.start_date,
        end_date=body.end_date,
        is_current=body.is_current,
    )
    db.add(y)
    db.commit()
    db.refresh(y)
    return {
        "id": y.id,
        "name": y.name,
        "is_current": y.is_current,
        "start_date": y.start_date.isoformat() if y.start_date else None,
        "end_date": y.end_date.isoformat() if y.end_date else None,
    }


@router.get("/academic-years")
def list_academic_years(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(AcademicYear)
        .filter_by(institution_id=user.institution_id)
        .order_by(AcademicYear.created_at.desc())
        .all()
    )
    return [
        {
            "id": y.id,
            "name": y.name,
            "is_current": y.is_current,
            "start_date": y.start_date.isoformat() if y.start_date else None,
            "end_date": y.end_date.isoformat() if y.end_date else None,
        }
        for y in rows
    ]


@router.put("/academic-years/{year_id}")
def update_academic_year(
    year_id: str,
    body: AcademicYearIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    y = _scoped_row(db, AcademicYear, year_id, user)
    if body.is_current:
        db.query(AcademicYear).filter_by(institution_id=user.institution_id).update(
            {"is_current": False}
        )
    y.name = body.name
    y.start_date = body.start_date
    y.end_date = body.end_date
    y.is_current = body.is_current
    db.commit()
    db.refresh(y)
    return {
        "id": y.id,
        "name": y.name,
        "is_current": y.is_current,
        "start_date": y.start_date.isoformat() if y.start_date else None,
        "end_date": y.end_date.isoformat() if y.end_date else None,
    }


@router.post("/academic-years/{year_id}/set-current")
def set_current_year(
    year_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    y = _scoped_row(db, AcademicYear, year_id, user)
    db.query(AcademicYear).filter_by(institution_id=user.institution_id).update(
        {"is_current": False}
    )
    y.is_current = True
    db.commit()
    db.refresh(y)
    return {"id": y.id, "name": y.name, "is_current": True}


@router.delete("/academic-years/{year_id}", status_code=204)
def delete_academic_year(
    year_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    y = _scoped_row(db, AcademicYear, year_id, user)
    db.delete(y)
    db.commit()


# ---------------------------------------------------------------------------
# semesters
# ---------------------------------------------------------------------------


class SemesterIn(BaseModel):
    academic_year_id: str
    course_id: str
    name: str
    number: int
    start_date: date | None = None
    end_date: date | None = None


@router.post("/semesters", status_code=201)
def create_semester(body: SemesterIn, user: User = Depends(admin_hod), db: Session = Depends(get_db)):
    _owned_course(db, body.course_id, user)
    _scoped_row(db, AcademicYear, body.academic_year_id, user)
    s = Semester(
        academic_year_id=body.academic_year_id,
        course_id=body.course_id,
        name=body.name,
        number=body.number,
        start_date=body.start_date,
        end_date=body.end_date,
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return {"id": s.id, "name": s.name, "number": s.number}


@router.get("/semesters")
def list_semesters(
    course_id: str | None = None,
    academic_year_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Semester).join(Course, Course.id == Semester.course_id).filter(
        Course.institution_id == user.institution_id
    )
    if course_id:
        q = q.filter(Semester.course_id == course_id)
    if academic_year_id:
        q = q.filter(Semester.academic_year_id == academic_year_id)
    rows = q.order_by(Semester.number).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "number": s.number,
            "course_id": s.course_id,
            "academic_year_id": s.academic_year_id,
        }
        for s in rows
    ]


@router.get("/semesters/{semester_id}")
def get_semester(semester_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _course_of_semester(db, semester_id, user)
    sem = db.get(Semester, semester_id)
    divisions = db.query(Division).filter_by(semester_id=sem.id).order_by(Division.name).all()
    subjects = db.query(Subject).filter_by(semester_id=sem.id).order_by(Subject.name).all()
    return {
        "id": sem.id,
        "name": sem.name,
        "number": sem.number,
        "divisions": [{"id": d.id, "name": d.name} for d in divisions],
        "subjects": [{"id": s.id, "name": s.name, "code": s.code} for s in subjects],
    }


@router.put("/semesters/{semester_id}")
def update_semester(
    semester_id: str,
    body: SemesterIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    _course_of_semester(db, semester_id, user)
    _owned_course(db, body.course_id, user)
    _scoped_row(db, AcademicYear, body.academic_year_id, user)
    s = db.get(Semester, semester_id)
    s.academic_year_id = body.academic_year_id
    s.course_id = body.course_id
    s.name = body.name
    s.number = body.number
    s.start_date = body.start_date
    s.end_date = body.end_date
    db.commit()
    db.refresh(s)
    return {"id": s.id, "name": s.name, "number": s.number}


@router.delete("/semesters/{semester_id}", status_code=204)
def delete_semester(
    semester_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    _course_of_semester(db, semester_id, user)
    sem = db.get(Semester, semester_id)
    db.delete(sem)
    db.commit()


# ---------------------------------------------------------------------------
# divisions
# ---------------------------------------------------------------------------


class DivisionIn(BaseModel):
    semester_id: str
    name: str


@router.post("/divisions", status_code=201)
def create_division(body: DivisionIn, user: User = Depends(admin_hod), db: Session = Depends(get_db)):
    _course_of_semester(db, body.semester_id, user)
    d = Division(semester_id=body.semester_id, name=body.name)
    db.add(d)
    db.commit()
    db.refresh(d)
    return {"id": d.id, "name": d.name, "semester_id": d.semester_id}


@router.get("/divisions")
def list_divisions(
    semester_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Division)
        .join(Semester, Semester.id == Division.semester_id)
        .join(Course, Course.id == Semester.course_id)
        .filter(Course.institution_id == user.institution_id)
    )
    if semester_id:
        q = q.filter(Division.semester_id == semester_id)
    rows = q.order_by(Division.name).all()
    return [{"id": d.id, "name": d.name, "semester_id": d.semester_id} for d in rows]


@router.delete("/divisions/{division_id}", status_code=204)
def delete_division(
    division_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    div = db.get(Division, division_id)
    if not div:
        raise HTTPException(404, "Division not found")
    _course_of_semester(db, div.semester_id, user)
    db.delete(div)
    db.commit()


# ---------------------------------------------------------------------------
# subjects
# ---------------------------------------------------------------------------


class SubjectIn(BaseModel):
    semester_id: str
    department_id: str | None = None
    name: str
    code: str | None = None
    credits: int = 4


@router.post("/subjects", status_code=201)
def create_subject(body: SubjectIn, user: User = Depends(admin_hod), db: Session = Depends(get_db)):
    _course_of_semester(db, body.semester_id, user)
    dep = _resolve_department(db, body.department_id, user)
    s = Subject(
        semester_id=body.semester_id,
        department_id=dep.id if dep else None,
        name=body.name,
        code=body.code,
        credits=body.credits,
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return {"id": s.id, "name": s.name, "code": s.code, "semester_id": s.semester_id}


@router.get("/subjects")
def list_subjects(
    semester_id: str | None = None,
    department_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Subject)
        .join(Semester, Semester.id == Subject.semester_id)
        .join(Course, Course.id == Semester.course_id)
        .filter(Course.institution_id == user.institution_id)
    )
    if semester_id:
        q = q.filter(Subject.semester_id == semester_id)
    if department_id:
        q = q.filter(Subject.department_id == department_id)
    if user.role == "hod" and user.department_id:
        q = q.filter(Subject.department_id == user.department_id)
    rows = q.order_by(Subject.name).all()
    sem_ids = {s.semester_id for s in rows}
    sems = {sm.id: sm.name for sm in db.query(Semester).filter(Semester.id.in_(sem_ids)).all()} if sem_ids else {}
    return [
        {
            "id": s.id,
            "name": s.name,
            "code": s.code,
            "credits": s.credits,
            "semester_id": s.semester_id,
            "semester_name": sems.get(s.semester_id),
        }
        for s in rows
    ]


@router.get("/subjects/{subject_id}")
def get_subject(subject_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = db.get(Subject, subject_id)
    if not sub:
        raise HTTPException(404, "Subject not found")
    _course_of_semester(db, sub.semester_id, user)
    return {
        "id": sub.id,
        "name": sub.name,
        "code": sub.code,
        "credits": sub.credits,
        "semester_id": sub.semester_id,
        "department_id": sub.department_id,
    }


@router.put("/subjects/{subject_id}")
def update_subject(
    subject_id: str,
    body: SubjectIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    sub = db.get(Subject, subject_id)
    if not sub:
        raise HTTPException(404, "Subject not found")
    _course_of_semester(db, sub.semester_id, user)
    _course_of_semester(db, body.semester_id, user)
    dep = _resolve_department(db, body.department_id, user)
    sub.semester_id = body.semester_id
    sub.department_id = dep.id if dep else None
    sub.name = body.name
    sub.code = body.code
    sub.credits = body.credits
    db.commit()
    db.refresh(sub)
    return {"id": sub.id, "name": sub.name, "code": sub.code}


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(
    subject_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    sub = db.get(Subject, subject_id)
    if not sub:
        raise HTTPException(404, "Subject not found")
    _course_of_semester(db, sub.semester_id, user)
    db.delete(sub)
    db.commit()


# ---------------------------------------------------------------------------
# teacher → subject → division assignments
# ---------------------------------------------------------------------------


class TeacherSubjectIn(BaseModel):
    user_id: str
    subject_id: str
    division_id: str


@router.get("/teachers")
def list_teachers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Users with role=instructor in this institution (for assignment dropdowns)."""
    q = db.query(User).filter_by(institution_id=user.institution_id, role="instructor")
    if user.role == "hod" and user.department_id:
        q = q.filter_by(department_id=user.department_id)
    rows = q.order_by(User.name).all()
    return [{"id": u.id, "name": u.name, "email": u.email, "department_id": u.department_id} for u in rows]


@router.get("/students")
def list_students(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Users with role=student in this institution (for enrollment dropdowns)."""
    rows = (
        db.query(User)
        .filter_by(institution_id=user.institution_id, role="student")
        .order_by(User.name)
        .all()
    )
    return [
        {"id": u.id, "name": u.name, "email": u.email, "roll_number": u.roll_number}
        for u in rows
    ]


@router.post("/teacher-subjects", status_code=201)
def assign_teacher(
    body: TeacherSubjectIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    teacher = db.get(User, body.user_id)
    if not teacher or teacher.institution_id != user.institution_id:
        raise HTTPException(404, "Teacher not found")
    if teacher.role != "instructor":
        raise HTTPException(400, "Only instructor users can be assigned subjects")

    sub = db.get(Subject, body.subject_id)
    if not sub:
        raise HTTPException(404, "Subject not found")
    _course_of_semester(db, sub.semester_id, user)

    div = db.get(Division, body.division_id)
    if not div:
        raise HTTPException(404, "Division not found")
    _course_of_semester(db, div.semester_id, user)

    exists = (
        db.query(TeacherSubject)
        .filter_by(subject_id=body.subject_id, division_id=body.division_id)
        .first()
    )
    if exists:
        raise HTTPException(409, "Subject already assigned to a teacher for this division")

    ts = TeacherSubject(
        institution_id=user.institution_id,
        user_id=body.user_id,
        subject_id=body.subject_id,
        division_id=body.division_id,
    )
    db.add(ts)
    db.commit()
    db.refresh(ts)
    return {"id": ts.id, "user_id": ts.user_id, "subject_id": ts.subject_id, "division_id": ts.division_id}


@router.get("/teacher-subjects")
def list_teacher_subjects(
    user_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(TeacherSubject).filter(TeacherSubject.institution_id == user.institution_id)
    if user_id:
        q = q.filter(TeacherSubject.user_id == user_id)
    elif user.role == "instructor":
        q = q.filter(TeacherSubject.user_id == user.id)
    rows = q.all()

    subject_ids = {t.subject_id for t in rows}
    division_ids = {t.division_id for t in rows}
    subj = {s.id: s for s in db.query(Subject).filter(Subject.id.in_(subject_ids)).all()} if subject_ids else {}
    divs = {d.id: d for d in db.query(Division).filter(Division.id.in_(division_ids)).all()} if division_ids else {}
    sem_ids = {s.semester_id for s in subj.values() if s.semester_id}
    sems = {sm.id: sm.name for sm in db.query(Semester).filter(Semester.id.in_(sem_ids)).all()} if sem_ids else {}
    users = {u.id: u for u in db.query(User).filter(User.id.in_({t.user_id for t in rows})).all()} if rows else {}

    return [
        {
            "id": t.id,
            "user_id": t.user_id,
            "teacher_name": users[t.user_id].name if t.user_id in users else "Unknown",
            "subject_id": t.subject_id,
            "subject_name": subj[t.subject_id].name if t.subject_id in subj else "Unknown",
            "division_id": t.division_id,
            "division_name": divs[t.division_id].name if t.division_id in divs else "Unknown",
            "semester_name": sems.get(subj[t.subject_id].semester_id) if t.subject_id in subj else None,
        }
        for t in rows
    ]


@router.delete("/teacher-subjects/{assignment_id}", status_code=204)
def unassign_teacher(
    assignment_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    ts = db.get(TeacherSubject, assignment_id)
    if not ts:
        raise HTTPException(404, "Assignment not found")
    if ts.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    if user.role == "hod" and user.department_id:
        sub = db.get(Subject, ts.subject_id)
        _course_of_semester(db, sub.semester_id, user) if sub else None
    db.delete(ts)
    db.commit()


# ---------------------------------------------------------------------------
# student enrollments
# ---------------------------------------------------------------------------


class EnrollmentIn(BaseModel):
    user_id: str
    semester_id: str
    division_id: str | None = None
    roll_number: str | None = None


@router.post("/student-enrollments", status_code=201)
def create_enrollment(
    body: EnrollmentIn,
    user: User = Depends(admin_hod),
    db: Session = Depends(get_db),
):
    student = db.get(User, body.user_id)
    if not student or student.institution_id != user.institution_id:
        raise HTTPException(404, "Student not found")
    if student.role != "student":
        raise HTTPException(400, "Only student users can be enrolled")

    _course_of_semester(db, body.semester_id, user)
    if body.division_id:
        div = db.get(Division, body.division_id)
        if not div:
            raise HTTPException(404, "Division not found")
        _course_of_semester(db, div.semester_id, user)

    exists = (
        db.query(StudentEnrollment)
        .filter_by(user_id=body.user_id, semester_id=body.semester_id)
        .first()
    )
    if exists:
        raise HTTPException(409, "Student already enrolled in this semester")

    e = StudentEnrollment(
        institution_id=user.institution_id,
        user_id=body.user_id,
        semester_id=body.semester_id,
        division_id=body.division_id,
        roll_number=body.roll_number,
    )
    db.add(e)
    db.commit()
    db.refresh(e)
    return {
        "id": e.id,
        "user_id": e.user_id,
        "semester_id": e.semester_id,
        "division_id": e.division_id,
        "roll_number": e.roll_number,
    }


@router.get("/student-enrollments")
def list_enrollments(
    division_id: str | None = None,
    semester_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(StudentEnrollment).filter(
        StudentEnrollment.institution_id == user.institution_id
    )
    if user.role == "student":
        q = q.filter(StudentEnrollment.user_id == user.id)
    if division_id:
        q = q.filter(StudentEnrollment.division_id == division_id)
    if semester_id:
        q = q.filter(StudentEnrollment.semester_id == semester_id)
    rows = q.all()

    user_ids = {e.user_id for e in rows}
    sem_ids = {e.semester_id for e in rows}
    div_ids = {e.division_id for e in rows if e.division_id}
    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}
    sems = {s.id: s for s in db.query(Semester).filter(Semester.id.in_(sem_ids)).all()} if sem_ids else {}
    divs = {d.id: d for d in db.query(Division).filter(Division.id.in_(div_ids)).all()} if div_ids else {}

    return [
        {
            "id": e.id,
            "user_id": e.user_id,
            "student_name": users[e.user_id].name if e.user_id in users else "Unknown",
            "student_email": users[e.user_id].email if e.user_id in users else "",
            "semester_id": e.semester_id,
            "semester_name": sems[e.semester_id].name if e.semester_id in sems else "Unknown",
            "division_id": e.division_id,
            "division_name": divs[e.division_id].name if e.division_id in divs else "Unknown",
            "roll_number": e.roll_number,
        }
        for e in rows
    ]


@router.get("/student-enrollments/{enrollment_id}")
def get_enrollment(
    enrollment_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    e = db.get(StudentEnrollment, enrollment_id)
    if not e:
        raise HTTPException(404, "Enrollment not found")
    if e.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    if user.role == "student" and e.user_id != user.id:
        raise HTTPException(403, "Forbidden")
    return {
        "id": e.id,
        "user_id": e.user_id,
        "semester_id": e.semester_id,
        "division_id": e.division_id,
        "roll_number": e.roll_number,
    }


@router.delete("/student-enrollments/{enrollment_id}", status_code=204)
def delete_enrollment(
    enrollment_id: str, user: User = Depends(admin_hod), db: Session = Depends(get_db)
):
    e = db.get(StudentEnrollment, enrollment_id)
    if not e:
        raise HTTPException(404, "Enrollment not found")
    if e.institution_id != user.institution_id:
        raise HTTPException(403, "Wrong institution")
    if user.role == "hod" and user.department_id:
        _course_of_semester(db, e.semester_id, user)
    db.delete(e)
    db.commit()