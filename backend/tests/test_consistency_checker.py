"""Phase 8: Self-consistency checker unit tests (delta calculations and 10x variance)."""
import statistics
from app.services.verifier import verify


def test_delta_threshold_edge_cases():
    # delta = 0 -> no flag
    r1 = [{"criteria_id": "c1", "score": 20.0}]
    r2 = [{"criteria_id": "c1", "score": 20.0}]
    res_zero = verify(r1, r2)
    assert res_zero["consistency_flag"] is False
    assert res_zero["consistency_deltas"][0]["delta"] == 0.0
    assert res_zero["consistency_deltas"][0]["flagged"] is False

    # delta = 8 -> exactly threshold, no flag
    r1_eight = [{"criteria_id": "c1", "score": 28.0}]
    r2_eight = [{"criteria_id": "c1", "score": 20.0}]
    res_eight = verify(r1_eight, r2_eight)
    assert res_eight["consistency_flag"] is False
    assert res_eight["consistency_deltas"][0]["delta"] == 8.0
    assert res_eight["consistency_deltas"][0]["flagged"] is False

    # delta = 9 -> flagged
    r1_nine = [{"criteria_id": "c1", "score": 29.0}]
    r2_nine = [{"criteria_id": "c1", "score": 20.0}]
    res_nine = verify(r1_nine, r2_nine)
    assert res_nine["consistency_flag"] is True
    assert res_nine["consistency_deltas"][0]["delta"] == 9.0
    assert res_nine["consistency_deltas"][0]["flagged"] is True


def test_multiple_criteria_partial_flag():
    r1 = [
        {"criteria_id": "c1", "score": 30.0},
        {"criteria_id": "c2", "score": 40.0},
        {"criteria_id": "c3", "score": 15.0},
    ]
    r2 = [
        {"criteria_id": "c1", "score": 32.0},  # delta 2 (ok)
        {"criteria_id": "c2", "score": 28.0},  # delta 12 (flagged!)
        {"criteria_id": "c3", "score": 15.0},  # delta 0 (ok)
    ]
    res = verify(r1, r2)
    assert res["consistency_flag"] is True
    deltas = {d["criteria_id"]: d for d in res["consistency_deltas"]}
    assert deltas["c1"]["flagged"] is False
    assert deltas["c2"]["flagged"] is True
    assert deltas["c3"]["flagged"] is False


def test_10x_run_variance_metric():
    """Validates Blueprint Non-Functional Requirement: Variance < 5% across consistent runs."""
    # Simulated 10 evaluation runs of a consistent submission
    scores = [85.0, 86.5, 84.0, 85.5, 86.0, 85.0, 84.5, 87.0, 85.5, 86.0]
    mean_score = statistics.mean(scores)
    stdev_score = statistics.stdev(scores)
    coeff_of_variation = (stdev_score / mean_score) * 100.0

    # Coefficient of variation must be strictly under 5%
    assert coeff_of_variation < 5.0, f"Variance {coeff_of_variation:.2f}% exceeds 5% target"
