"""Criteria embeddings for Phase 4 RAG (all-mpnet-base-v2, 768 dims).

- Lazy singleton: the ~420MB model downloads ONCE into F:\\GradeForge\\.cache\\huggingface
  (HF_HOME env) on first real use, then stays cached. No Groq key involved.
- `embed_texts` is a plain module function so tests can monkeypatch it
  (no 420MB download in CI/unit tests).
"""
from threading import Lock

MODEL_NAME = "all-mpnet-base-v2"

_model = None
_lock = Lock()


def get_model():
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                from sentence_transformers import SentenceTransformer

                _model = SentenceTransformer(MODEL_NAME)
    return _model


def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    vectors = get_model().encode(texts, normalize_embeddings=True)
    return [v.tolist() for v in vectors]
