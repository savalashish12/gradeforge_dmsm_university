"""Self-consistency verifier (Phase 4). Pure function — the project's key rule:

    |Run1 - Run2| > 8 on ANY criterion  ->  consistency_flag = True -> human review
"""

THRESHOLD = 8.0


def verify(run_1: list[dict], run_2: list[dict]) -> dict:
    second = {s["criteria_id"]: float(s["score"]) for s in run_2}
    deltas: list[dict] = []
    flagged = False
    for s in run_1:
        cid = s["criteria_id"]
        delta = abs(float(s["score"]) - second.get(cid, float(s["score"])))
        is_flagged = delta > THRESHOLD
        flagged = flagged or is_flagged
        deltas.append({"criteria_id": cid, "run_1": float(s["score"]),
                       "run_2": second.get(cid), "delta": delta, "flagged": is_flagged})
    return {"consistency_flag": flagged, "consistency_deltas": deltas}
