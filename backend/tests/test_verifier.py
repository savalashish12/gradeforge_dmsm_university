"""Phase 4 gate (unit): verifier threshold rule. Pure, instant."""
from app.services.verifier import THRESHOLD, verify

R1 = [{"criteria_id": "a", "score": 26, "justification": "good"},
      {"criteria_id": "b", "score": 20, "justification": "ok"}]


def test_no_flag_when_close():
    r2 = [{"criteria_id": "a", "score": 25, "justification": "good"},
          {"criteria_id": "b", "score": 22, "justification": "ok"}]
    out = verify(R1, r2)
    assert out["consistency_flag"] is False
    assert all(not d["flagged"] for d in out["consistency_deltas"])


def test_boundary_8_is_not_flagged():
    r2 = [{"criteria_id": "a", "score": 18, "justification": "x"},   # delta exactly 8
          {"criteria_id": "b", "score": 20, "justification": "ok"}]
    out = verify(R1, r2)
    assert out["consistency_flag"] is False
    assert THRESHOLD == 8.0


def test_flag_above_8():
    r2 = [{"criteria_id": "a", "score": 10, "justification": "bad"},  # delta 16
          {"criteria_id": "b", "score": 20, "justification": "ok"}]
    out = verify(R1, r2)
    assert out["consistency_flag"] is True
    by_id = {d["criteria_id"]: d for d in out["consistency_deltas"]}
    assert by_id["a"]["flagged"] is True and by_id["a"]["delta"] == 16
    assert by_id["b"]["flagged"] is False
