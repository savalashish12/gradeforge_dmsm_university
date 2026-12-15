"""GradeForge API entrypoint - core routers, hardening middleware (P9)."""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api import (
    alerts,
    analytics,
    assignments,
    attendance,
    audit,
    auth,
    evaluations,
    helpdesk,
    institute,
    marks,
    notifications,
    performance,
    placement,
    public,
    reports,
    rubrics,
    services,
    submissions,
)
from app.core.config import settings

logger = logging.getLogger("gradeforge.http")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # P4: daily 08:00 Asia/Kolkata alert run (only when ALERTS_ENABLED).
    scheduler = None
    if settings.ALERTS_ENABLED:
        from apscheduler.schedulers.asyncio import AsyncIOScheduler
        from apscheduler.triggers.cron import CronTrigger

        from app.core.database import SessionLocal
        from app.services.alerts import run_alerts

        def _job():
            db = SessionLocal()
            try:
                run_alerts(db, dry_run=settings.ALERTS_DRY_RUN)
            except Exception:
                db.rollback()
            finally:
                db.close()

        scheduler = AsyncIOScheduler(timezone="Asia/Kolkata")
        scheduler.add_job(_job, CronTrigger(hour=8, minute=0), id="daily-alerts", replace_existing=True)
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


OPENAPI_TAGS = [
    {"name": "auth", "description": "Registration, sign-in, password and account security."},
    {"name": "institute", "description": "University structure: departments, programmes, terms, divisions, subjects."},
    {"name": "attendance", "description": "Daily key and QR attendance sessions."},
    {"name": "marks", "description": "Mark components, gradebook and results publishing."},
    {"name": "assignments", "description": "Assignments and rubrics."},
    {"name": "submissions", "description": "Student uploads and AI evaluation lifecycle."},
    {"name": "evaluations", "description": "AI evaluations, consistency review and publishing."},
    {"name": "analytics", "description": "Performance and AI analytics."},
    {"name": "notifications", "description": "In-app notifications."},
    {"name": "reports", "description": "Progress reports and public document verification."},
    {"name": "alerts", "description": "At-risk student alerts."},
    {"name": "audit", "description": "Security audit log (admin)."},
    {"name": "placement", "description": "Training & placement: companies, drives, applications."},
    {"name": "services", "description": "Student services portal requests."},
    {"name": "helpdesk", "description": "Support tickets."},
    {"name": "performance", "description": "Composite performance scores."},
    {"name": "rubrics", "description": "Scoring rubrics."},
]

app = FastAPI(title="GradeForge", version="0.1.0", lifespan=lifespan, openapi_tags=OPENAPI_TAGS)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RequestIdMiddleware:
    """Assign/propagate X-Request-ID and emit one structured log line per request."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = scope.get("headers") and next(
            (v.decode() for k, v in scope["headers"] if k.lower() == b"x-request-id"), None
        ) or str(uuid.uuid4())
        scope.setdefault("state", {})["request_id"] = request_id
        started = time.perf_counter()
        status_code = 500

        async def send_wrapper(message):
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message.get("status", status_code)
                headers = [(k, v) for k, v in message.get("headers", []) if k.lower() != b"x-request-id"]
                headers.append((b"x-request-id", request_id.encode()))
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, send_wrapper)
        elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
        logger.info(
            "request_id=%s method=%s path=%s status=%s ms=%s",
            request_id, scope.get("method"), scope.get("path"), status_code, elapsed_ms,
        )


app.add_middleware(RequestIdMiddleware)


def _error_body(request: Request, status_code: int, detail):
    request_id = getattr(request.state, "request_id", None)
    message = detail if isinstance(detail, str) else "Request validation failed"
    return {
        "detail": detail,
        "error": {"code": status_code, "message": message},
        "request_id": request_id,
        "status": status_code,
    }


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content=_error_body(request, exc.status_code, exc.detail))


@app.exception_handler(StarletteHTTPException)
async def starlette_http_exception_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse(status_code=exc.status_code, content=_error_body(request, exc.status_code, exc.detail))


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(status_code=422, content=_error_body(request, 422, jsonable_encoder(exc.errors())))


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error request_id=%s path=%s", getattr(request.state, "request_id", None), request.url.path)
    return JSONResponse(status_code=500, content=_error_body(request, 500, "Internal server error"))


app.include_router(auth.router)
app.include_router(institute.router)
app.include_router(attendance.router)
app.include_router(marks.router)
app.include_router(notifications.router)
app.include_router(performance.router)
app.include_router(assignments.router)
app.include_router(rubrics.router)
app.include_router(submissions.router)
app.include_router(evaluations.router)
app.include_router(analytics.router)
app.include_router(reports.router)
app.include_router(alerts.router)
app.include_router(audit.router)
app.include_router(placement.router)
app.include_router(public.router)
app.include_router(services.router)
app.include_router(helpdesk.router)


def _polish_openapi() -> None:
    """P9: every route gets a tag + a readable summary in Swagger UI."""
    tag_by_prefix = {
        "auth": "auth", "institutions": "auth", "users": "auth",
        "institute": "institute", "departments": "institute", "courses": "institute",
        "semesters": "institute", "divisions": "institute", "subjects": "institute",
        "academic-years": "institute", "student-enrollments": "institute", "teacher-subjects": "institute",
        "attendance": "attendance", "sessions": "attendance", "mark": "attendance", "mark-qr": "attendance",
        "marks": "marks", "gradebook": "marks",
        "assignments": "assignments", "rubrics": "rubrics",
        "submissions": "submissions",
        "evaluations": "evaluations", "analytics": "analytics",
        "notifications": "notifications", "reports": "reports", "public": "reports",
        "alerts": "alerts", "audit": "audit",
        "placement": "placement", "companies": "placement", "drives": "placement",
        "services": "services", "helpdesk": "helpdesk", "tickets": "helpdesk",
        "performance": "performance", "health": "audit",
    }
    for route in app.routes:
        if not hasattr(route, "endpoint"):
            continue
        path = getattr(route, "path", "") or ""
        first = path.strip("/").split("/")[0] if path.strip("/") else ""
        if not getattr(route, "tags", None):
            route.tags = [tag_by_prefix.get(first, "GradeForge")]
        endpoint = route.endpoint
        doc = (getattr(endpoint, "__doc__", None) or "").strip().splitlines()
        summary = doc[0].strip() if doc else ""
        if not summary:
            name = getattr(endpoint, "__name__", "endpoint").replace("_", " ")
            summary = name[:1].upper() + name[1:]
        if not getattr(route, "summary", None) or route.summary == endpoint.__name__:
            route.summary = summary


_polish_openapi()


@app.get("/", summary="Service info", tags=["audit"])
def root():
    return {"name": "GradeForge", "version": "0.1.0"}


@app.get("/health", summary="Health check with database ping", tags=["audit"])
def health(request: Request):
    db_ok = False
    db_label = _safe_db_label()
    try:
        from sqlalchemy import text

        from app.core.database import SessionLocal

        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
            db_ok = True
        finally:
            db.close()
    except Exception:
        db_ok = False
    body = {
        "status": "ok" if db_ok else "degraded",
        "db": "ok" if db_ok else "error",
        "db_label": db_label,
        "request_id": getattr(request.state, "request_id", None),
    }
    return JSONResponse(status_code=200 if db_ok else 503, content=body)


def _safe_db_label() -> str:
    """Dialect + host/db only — credentials must NEVER appear in responses."""
    try:
        from sqlalchemy.engine import make_url

        u = make_url(settings.DATABASE_URL)
        if u.host:
            return f"{u.drivername}://{u.host}/{u.database}"
        return f"{u.drivername}:{u.database}"
    except Exception:
        return "unknown"
