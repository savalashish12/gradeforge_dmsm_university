"""Rubric validation + Groq prompt builder (Phase 3).

Rules (non-negotiable, enforced in API + tests):
- criterion weights must sum to 100 (±0.01 tolerance for float dust)
- every max_score must be positive
- every criterion needs a non-empty description (the AI grades from it)
"""

ASSIGNMENT_TYPES = ("code", "essay", "report", "case_study")


def validate_criteria(criteria: list[dict]) -> list[dict]:
    if not criteria:
        raise ValueError("Rubric needs at least one criterion")
    total = 0.0
    for c in criteria:
        for key in ("name", "weight", "max_score", "description"):
            if key not in c:
                raise ValueError(f"Criterion missing '{key}': {c}")
        if not str(c["description"]).strip():
            raise ValueError(f"Criterion '{c['name']}' needs a description")
        if float(c["max_score"]) <= 0:
            raise ValueError(f"Criterion '{c['name']}' max_score must be positive")
        total += float(c["weight"])
    if abs(total - 100.0) > 0.01:
        raise ValueError(f"Weights sum to {total}, must be 100")
    return criteria


def build_scoring_prompt(rubric: dict, chunks: list[str], rag_context: list[dict],
                         excerpts: list[str] | None = None) -> str:
    """Deterministic prompt from rubric JSON. Same inputs -> same prompt text."""
    criteria_str = "\n".join(
        f"- {c['name']} (max {c['max_score']}pts, weight {c['weight']}%): {c['description']}"
        for c in rubric["criteria"]
    )
    submission_text = "\n\n".join(chunks[:10])
    context_str = "\n".join(
        f"[Example] Score {e['score']}: {e['justification']}" for e in rag_context
    ) or "(no past examples yet)"
    excerpt_str = ""
    if excerpts:
        excerpt_str = "\n\nMOST RELEVANT EXCERPTS:\n" + "\n---\n".join(excerpts[:8])

    return f"""You are an expert academic evaluator. Score this submission against the rubric.

RUBRIC CRITERIA:
{criteria_str}

SUBMISSION:
{submission_text}{excerpt_str}

PAST EXAMPLES FOR CALIBRATION:
{context_str}

Return JSON: {{"criteria_scores": [{{"criteria_id": "...", "score": 0, "justification": "..."}}]}}"""
