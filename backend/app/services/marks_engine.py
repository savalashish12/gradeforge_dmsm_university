"""Marks engine (Phase 11). Pure functions — no DB access.

Weighted subject % normalises by the SUM of component weights, so it stays
correct while a teacher is still setting up components (partial or >100
totals). Letter grades use the standard 10-point scale (confirmed 2026-09-12):
O>=85, A+>=75, A>=65, B+>=55, B>=45, C>=35, F<35.
"""

from statistics import mean, median

GRADE_CUT_OFFS_UG_PG: list[tuple[float, str]] = [
    (85.0, "O"),
    (75.0, "A+"),
    (65.0, "A"),
    (55.0, "B+"),
    (45.0, "B"),
    (35.0, "C"),
    (0.0, "F"),
]

# Junior (11-12, annual) - percentage/class style.
GRADE_CUT_OFFS_JUNIOR: list[tuple[float, str]] = [
    (75.0, "Distinction"),
    (60.0, "First Class"),
    (50.0, "Second Class"),
    (35.0, "Pass"),
    (0.0, "Fail"),
]


GRADE_POINTS: dict[str, float] = {"O": 10.0, "A+": 9.0, "A": 8.0, "B+": 7.0, "B": 6.0, "C": 5.0, "F": 0.0}


def _is_junior(wing: str | None) -> bool:
    return (wing or "").lower() == "junior"


def calculate_grade(pct: float, wing: str | None = None) -> str:
    """Letter/class grade for a percentage (0-100), per DMSM wing."""
    cutoffs = GRADE_CUT_OFFS_JUNIOR if _is_junior(wing) else GRADE_CUT_OFFS_UG_PG
    for cut, grade in cutoffs:
        if pct >= cut:
            return grade
    return "F"


def grade_for(pct: float, wing: str | None = None) -> dict:
    """Grade + grade points. Junior has no points (points=None)."""
    grade = calculate_grade(pct, wing)
    return {"grade": grade, "points": None if _is_junior(wing) else GRADE_POINTS.get(grade, 0.0)}


def pass_mark(wing: str | None = None) -> float:
    return 35.0 if _is_junior(wing) else 40.0


def _credit_weighted_points(subjects: list[dict], wing: str | None) -> float | None:
    if _is_junior(wing) or not subjects:
        return None
    total_credits = 0.0
    weighted = 0.0
    for s in subjects:
        credits = float(s.get("credits") or 0)
        if credits <= 0:
            continue
        weighted += grade_for(float(s.get("pct") or 0), wing)["points"] * credits
        total_credits += credits
    if total_credits <= 0:
        return None
    return round(weighted / total_credits, 2)


def term_result(subjects: list[dict], wing: str | None = None) -> dict:
    """Per-term result from [{pct, credits}]: overall %, SGPA (ug/pg), pass/fail, failed indexes."""
    pcts = [float(s.get("pct") or 0) for s in subjects]
    threshold = pass_mark(wing)
    failed = [i for i, p in enumerate(pcts) if p < threshold]
    return {
        "overall_pct": overall_pct(pcts),
        "sgpa": _credit_weighted_points(subjects, wing),
        "result": "Pass" if pcts and not failed else "Fail",
        "failed": failed,
    }


def cgpa(subjects: list[dict], wing: str | None = None) -> float | None:
    """Credit-weighted CGPA across subjects (ug/pg only; junior -> None)."""
    return _credit_weighted_points(subjects, wing)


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


def subject_class_stats(scores: list[float], wing: str | None = None) -> dict:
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
        g = calculate_grade(float(s), wing)
        dist[g] = dist.get(g, 0) + 1
    return {
        "count": len(scores),
        "mean": round(mean(scores), 2),
        "min": round(min(scores), 2),
        "max": round(max(scores), 2),
        "median": round(median(scores), 2),
        "grade_distribution": dist,
    }
