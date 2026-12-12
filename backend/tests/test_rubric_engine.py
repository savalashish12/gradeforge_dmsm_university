"""Phase 3 gate (unit): rubric rules + prompt builder. No DB, no network."""
import pytest

from app.services.rubric_engine import build_scoring_prompt, validate_criteria

GOOD = [
    {"name": "Code Quality", "weight": 30, "max_score": 30, "description": "Clean code"},
    {"name": "Functionality", "weight": 30, "max_score": 30, "description": "It works"},
    {"name": "Docs", "weight": 20, "max_score": 20, "description": "Clear docs"},
    {"name": "Innovation", "weight": 20, "max_score": 20, "description": "New ideas"},
]


def test_weights_must_sum_to_100():
    validate_criteria(GOOD)  # sums to exactly 100 -> passes
    bad = [dict(GOOD[0], weight=25), *GOOD[1:]]  # sums to 95
    with pytest.raises(ValueError, match="must be 100"):
        validate_criteria(bad)


def test_max_score_positive_and_description_required():
    with pytest.raises(ValueError, match="positive"):
        validate_criteria([dict(GOOD[0], weight=100, max_score=0)])
    with pytest.raises(ValueError, match="description"):
        validate_criteria([dict(GOOD[0], weight=100, description="  ")])


def test_prompt_contains_everything():
    rubric = {"criteria": [{**c, "criteria_id": str(i)} for i, c in enumerate(GOOD)]}
    prompt = build_scoring_prompt(rubric, ["chunk one", "chunk two"],
                                  [{"score": 27, "justification": "good"}])
    for c in GOOD:
        assert c["name"] in prompt and c["description"] in prompt
    assert "chunk one" in prompt and "[Example] Score 27" in prompt
    assert "criteria_scores" in prompt
