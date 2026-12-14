"""Shared upload hardening (P9 follow-up): extension + content-signature
checks, size caps and random stored names for every upload endpoint."""
import os
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException

UPLOAD_ROOT = Path(os.environ.get("UPLOAD_ROOT") or r"F:\GradeForge\uploads")

MAX_SUBMISSION_BYTES = 10 * 1024 * 1024
MAX_DOC_BYTES = 5 * 1024 * 1024
SUBMISSION_EXTENSIONS = {".pdf", ".docx"}


def sniff_doc_type(data: bytes) -> str | None:
    """Content-sniff PDF/JPG/PNG by magic bytes; None when unrecognized."""
    if data.startswith(b"%PDF"):
        return "pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    return None


def check_size(data: bytes, limit: int, message: str) -> None:
    if len(data) > limit:
        raise HTTPException(400, message)


def validate_submission_upload(filename: str, data: bytes) -> str:
    """Return the validated suffix (with dot) or raise 400.

    Extension allow-list first, then the content signature must match it.
    """
    suffix = Path(filename or "").suffix.lower()
    if suffix not in SUBMISSION_EXTENSIONS:
        raise HTTPException(400, "Only PDF or DOCX files are accepted")
    if not data:
        raise HTTPException(400, "Empty file")
    check_size(data, MAX_SUBMISSION_BYTES, "File larger than 10 MB")
    if suffix == ".pdf" and not data.startswith(b"%PDF"):
        raise HTTPException(400, "File content does not match a PDF")
    if suffix == ".docx" and not data.startswith(b"PK\x03\x04"):
        raise HTTPException(400, "File content does not match a DOCX")
    return suffix


def random_stored_name(suffix: str) -> str:
    return f"{uuid4().hex}{suffix}"
