"""Feedback synthesizer (Phase 4). Deterministic merge of both runs — no LLM.

For each criterion: score = mean of both runs (1 decimal), justification =
both justifications joined. An LLM polish pass can be added later behind the
manual-Groq policy; the merge below is what reviewers and students see now.
"""


def synthesize(run_1: list[dict], run_2: list[dict]) -> list[dict]:
    second = {s["criteria_id"]: s for s in run_2}
    merged: list[dict] = []
    for s in run_1:
        other = second.get(s["criteria_id"], {"score": s["score"], "justification": ""})
        score = round((float(s["score"]) + float(other["score"])) / 2, 1)
        parts = [p for p in (s.get("justification", ""), other.get("justification", "")) if p]
        merged.append({"criteria_id": s["criteria_id"], "score": score,
                       "justification": " / ".join(parts)})
    return merged
