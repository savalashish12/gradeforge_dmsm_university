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
    ALLOWED_ORIGINS: str = "http://localhost:5173"

    @model_validator(mode="after")
    def _pin_sqlite_to_project(self):
        # Relative SQLite paths resolve against the process CWD — force them
        # under F:\GradeForge so the DB file always lands in one known place.
        if self.DATABASE_URL.startswith("sqlite:///./"):
            rel = self.DATABASE_URL.removeprefix("sqlite:///./")
            self.DATABASE_URL = f"sqlite:///{PROJECT_DIR}\\{rel}"
        return self


settings = Settings()
