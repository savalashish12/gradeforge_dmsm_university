"""GradeForge DB layer — SQLite file now, Neon Postgres later.

Local file:  F:\\GradeForge\\gradeforge.db  (single file, created on first connect)
Neon switch: change DATABASE_URL in .env to your Neon pooled URL, e.g.
    postgresql+psycopg://USER:PASSWORD@ep-xxx.neon.tech/gradeforge?sslmode=require
and install a Postgres driver. No model code changes needed — SQLAlchemy
generates the dialect-specific SQL. Tables are defined once as ORM models
(Phase 1) and created via Alembic migrations on either database.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    pass


def _make_engine():
    url = settings.DATABASE_URL
    if url.startswith("sqlite"):
        return create_engine(url, connect_args={"check_same_thread": False})
    return create_engine(url, pool_pre_ping=True)


engine = _make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> str:
    """Create the SQLite file + all registered tables. Returns resolved DB path/URL."""
    Base.metadata.create_all(bind=engine)
    if settings.DATABASE_URL.startswith("sqlite"):
        return r"F:\GradeForge\gradeforge.db"
    return settings.DATABASE_URL
