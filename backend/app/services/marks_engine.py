"""Marks engine (Phase 11). Pure functions — no DB access.

Weighted subject % normalises by the SUM of component weights, so it stays
correct while a teacher is still setting up components (partial or >100
totals). Letter grades use the standard 10-point scale (confirmed 2026-09-12):
O>=85, A+>=75, A>=65, B+>=55, B>=45, C>=35, F<35.
"""

from statistics import mean, median

GRADE_CUT_OFFS: list[tuple[float, str]] = [
    (85.0, "O"),
    (75.0, "A+"),
    (65.0, "A"),
    (55.0, "B+"),
    (45.0, "B"),
    (35.0, "C"),
    (0.0, "F"),
]


def calculate_grade(pct: float) -> str:
    """Letter grade for a percentage (0-100)."""
    for cut, grade in GRADE_CUT_OFFS:
        if pct >= cut:
            return grade
    return "F"


def subject_pct(rows: list[dict]) -> float:
    """Weighted % from rows of {obtained, max_marks, weight_pct}.

    contributions = (obtained / max) * weight; pct = total / sum(weights) * 100.
    Rows with max_marks <= 0 or weight <= 0 are skipped. Empty -> 0.0.
    """
    total = 0.0
    weights = 0.0
    for r in rows:
        max_m = float(r.get("max_marks") or 0)
        w = float(r.get("weight_pct") or 0)
        if max_m <= 0 or w <= 0:
            continue
        total += (float(r.get("obtained") or 0) / max_m) * w
        weights += w
    if weights <= 0:
        return 0.0
    return round(total / weights * 100, 2)


def overall_pct(subject_pcts: list[float]) -> float:
    """Mean of per-subject percentages. Empty -> 0.0."""
    if not subject_pcts:
        return 0.0
    return round(mean(subject_pcts), 2)


def subject_class_stats(scores: list[float]) -> dict:
    """Class stats for one subject: count/mean/min/max/median + grade counts."""
    if not scores:
        return {
            "count": 0,
            "mean": 0.0,
            "min": None,
            "max": None,
            "median": None,
            "grade_distribution": {},
        }
    dist: dict[str, int] = {}
    for s in scores:
        g = calculate_grade(float(s))
        dist[g] = dist.get(g, 0) + 1
    return {
        "count": len(scores),
        "mean": round(mean(scores), 2),
        "min": round(min(scores), 2),
        "max": round(max(scores), 2),
        "median": round(median(scores), 2),
        "grade_distribution": dist,
    }
