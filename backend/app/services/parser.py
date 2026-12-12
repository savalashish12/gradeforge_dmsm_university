"""Document parsing + paragraph chunking (Phase 4).

- PDF via PyMuPDF, DOCX via python-docx. Anything else -> 400-level ValueError.
- Chunks split on paragraphs, capped at MAX_WORDS (~380 words ≈ 512 tokens).
- Pure functions: no DB, no network — trivially unit-testable.
"""
from pathlib import Path

import pymupdf

MAX_WORDS = 380


def extract_text(file_path: str) -> str:
    suffix = Path(file_path).suffix.lower()
    if suffix == ".pdf":
        with pymupdf.open(file_path) as doc:
            return "\n\n".join(page.get_text() for page in doc)
    if suffix == ".docx":
        from docx import Document

        return "\n\n".join(p.text for p in Document(file_path).paragraphs)
    raise ValueError(f"Unsupported file type: {suffix or '(none)'}")


def chunk_text(text: str, max_words: int = MAX_WORDS) -> list[dict]:
    """Split paragraphs into chunks. Returns [{text, token_count}]."""
    paras = [p.strip() for p in text.split("\n") if p.strip()]
    chunks: list[dict] = []
    current: list[str] = []
    count = 0
    for para in paras:
        words = para.split()
        if current and count + len(words) > max_words:
            chunks.append(_pack(current))
            current, count = [], 0
        # a single monster paragraph gets hard-sliced on words
        while len(words) > max_words:
            chunks.append(_pack(words[:max_words]))
            words = words[max_words:]
        current.extend(words)
        count += len(words)
    if current:
        chunks.append(_pack(current))
    return chunks


def _pack(words: list[str]) -> dict:
    text = " ".join(words)
    return {"text": text, "token_count": len(words)}


def parse_document(file_path: str) -> list[dict]:
    text = extract_text(file_path)
    if not text.strip():
        raise ValueError("Document contains no extractable text")
    return chunk_text(text)
