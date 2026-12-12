"""GradeForge API entrypoint - Phase 1: core routers."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    analytics,
    assignments,
    attendance,
    auth,
    evaluations,
    institute,
    marks,
    notifications,
    performance,
    rubrics,
    submissions,
)
from app.core.config import settings

app = FastAPI(title="GradeForge", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.ALLOWED_ORIGINS.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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



@app.get("/")
def root():
    return {"name": "GradeForge", "version": "0.1.0"}


@app.get("/health")
def health():
    return {"status": "ok", "db": _safe_db_label()}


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
