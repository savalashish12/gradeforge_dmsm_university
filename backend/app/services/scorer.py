"""Groq rubric scorer (Phase 4). The ONLY module allowed to spend Groq quota.

Policy (see GradeForge_Plan.md): real calls happen ONLY when the user
explicitly orders a manual evaluation. Automated tests monkeypatch either
`score_with_temperature` or `groq.Groq` — no key, no network, no cost.
"""
import json

from app.services.rubric_engine import build_scoring_prompt

MODEL_DEFAULT = "llama-3.3-70b-versatile"


def score_with_temperature(
    rubric: dict,
    chunk_texts: list[str],
    rag_context: list[dict] | None = None,
    temperature: float = 0.0,
    model: str = MODEL_DEFAULT,
    excerpts: list[str] | None = None,
) -> list[dict]:
    """Score every criterion. Returns [{criteria_id, score, justification}]."""
    from groq import Groq  # lazy: no client (and no key needed) unless called

    prompt = build_scoring_prompt(rubric, chunk_texts, rag_context or [], excerpts=excerpts)
    response = Groq().chat.completions.create(
        model=model,
        messages=[{"role": "user", "content": prompt}],
        temperature=temperature,
        response_format={"type": "json_object"},
        max_tokens=2000,
    )
    data = json.loads(response.choices[0].message.content)
    return data["criteria_scores"]
