"""Performance analytics engine (Phase 13). Pure functions — no DB access.

Composite = attendance 20% + marks 50% + assignments 20% + AI eval 10%.
Empty slices (no sessions, no components, ...) are NEUTRAL (100.0) so new
students aren't flagged for data that doesn't exist yet.
"""

WEIGHTS = {"attendance": 0.20, "marks": 0.50, "assignments": 0.20, "eval": 0.10}

NEUTRAL = 100.0


def composite_score(attendance: float, marks: float, assignments: float, eval: float) -> float:
    total = (
        attendance * WEIGHTS["attendance"]
        + marks * WEIGHTS["marks"]
        + assignments * WEIGHTS["assignments"]
        + eval * WEIGHTS["eval"]
    )
    return round(total, 2)


def classify(composite: float) -> str:
    if composite >= 80:
        return "Excellent"
    if composite >= 60:
        return "Good"
    return "Needs Attention"


def flags_for(attendance: float, marks: float, composite: float) -> list[str]:
    flags = []
    if attendance < 75:
        flags.append("LOW_ATTENDANCE")
    if marks < 40:
        flags.append("LOW_MARKS")
    if composite < 50:
        flags.append("AT_RISK")
    return flags


def pct(part: int, total: int) -> float:
    """Percentage with neutral fallback on empty denominators."""
    if total <= 0:
        return NEUTRAL
    return round(part / total * 100, 2)
