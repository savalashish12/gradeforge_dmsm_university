"""GradeForge settings — reads F:\\GradeForge\\.env (never commit .env)."""
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_DIR = r"F:\GradeForge"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=r"F:\GradeForge\.env", extra="ignore")

    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    DATABASE_URL: str = r"sqlite:///./gradeforge.db"
    SECRET_KEY: str = "CHANGE_ME"
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    ATTENDANCE_QR_SECRET: str = ""
    PUBLIC_BASE_URL: str = "http://localhost:5173"
    ENVIRONMENT: str = "development"
    # P4 alerts
    ALERTS_ENABLED: bool = False
    ALERTS_DRY_RUN: bool = True
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""
    ALERT_ATTENDANCE_THRESHOLD: float = 75.0
    ALERT_MARKS_THRESHOLD: float = 40.0
    ALERT_COMPOSITE_THRESHOLD: float = 50.0
    ALERT_SUBMISSION_THRESHOLD: float = 50.0

    @model_validator(mode="after")
    def _pin_sqlite_to_project(self):
        # Relative SQLite paths resolve against the process CWD — force them
        # under F:\GradeForge so the DB file always lands in one known place.
        if self.DATABASE_URL.startswith("sqlite:///./"):
            rel = self.DATABASE_URL.removeprefix("sqlite:///./")
            self.DATABASE_URL = f"sqlite:///{PROJECT_DIR}\\{rel}"
        return self

    def cors_origins(self) -> list[str]:
        # Dev convenience: localhost origins are added only outside production.
        origins = [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        if self.ENVIRONMENT.strip().lower() != "production":
            for local in ("http://localhost:5173", "http://127.0.0.1:5173"):
                if local not in origins:
                    origins.append(local)
        return origins

    def qr_secret(self) -> str:
        return self.ATTENDANCE_QR_SECRET or self.SECRET_KEY


settings = Settings()
