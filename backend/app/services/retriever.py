"""Local cosine RAG (Phase 4). No pgvector yet — plain math over the JSON
vectors stored beside each chunk/criterion. Same interface the pgvector
retriever will implement after the Neon move.

Current candidate pool: the submission's own chunks, ranked per criterion.
After Phase 5 produces graded history, the pool extends to past evaluations.
"""
import math


def cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def top_k(query: list[float], candidates: list[tuple[int, list[float]]], k: int) -> list[int]:
    """Return indices of the k most similar candidates (best first)."""
    ranked = sorted(candidates, key=lambda ic: cosine(query, ic[1]), reverse=True)
    return [i for i, _ in ranked[:k]]


def retrieve_context(
    criteria: list[dict],
    chunks: list[str],
    chunk_embeddings: list[list[float]],
    k: int = 2,
) -> list[dict]:
    """Per criterion: k most similar chunks. Returns
    [{criteria_id, chunk_index, chunk_text}]."""
    if not chunks or not chunk_embeddings:
        return []
    pool = list(enumerate(chunk_embeddings))
    out: list[dict] = []
    for c in criteria:
        emb = c.get("embedding")
        if not emb:
            continue
        for idx in top_k(emb, pool, k):
            out.append({"criteria_id": c["criteria_id"], "chunk_index": idx,
                        "chunk_text": chunks[idx]})
    return out
