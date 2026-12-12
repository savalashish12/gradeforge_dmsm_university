"""Phase 4 gate (unit): scorer parses Groq JSON. groq.Groq is FAKED — the real
client (and key) is never constructed, so this test is offline and free."""
import json
from types import SimpleNamespace

import groq

from app.services import scorer

CANNED = {"criteria_scores": [
    {"criteria_id": "c1", "score": 24, "justification": "solid"},
    {"criteria_id": "c2", "score": 18, "justification": "thin"},
]}

RUBRIC = {"criteria": [
    {"criteria_id": "c1", "name": "Quality", "max_score": 30, "weight": 60,
     "description": "Clean work"},
    {"criteria_id": "c2", "name": "Depth", "max_score": 20, "weight": 40,
     "description": "Deep analysis"},
]}

seen: dict = {}


class _Completions:
    def create(self, **kwargs):
        seen.update(kwargs)
        msg = SimpleNamespace(content=json.dumps(CANNED))
        return SimpleNamespace(choices=[SimpleNamespace(message=msg)])


class _Chat:
    completions = _Completions()


class _FakeGroq:
    def __init__(self, *a, **k):
        self.chat = _Chat()


def test_scorer_parses_and_forwards_temperature(monkeypatch):
    monkeypatch.setattr(groq, "Groq", _FakeGroq)
    out = scorer.score_with_temperature(RUBRIC, ["some text"], [], temperature=0.3)
    assert out == CANNED["criteria_scores"]
    assert seen["temperature"] == 0.3
    assert seen["model"] == scorer.MODEL_DEFAULT
    assert seen["response_format"] == {"type": "json_object"}
    assert "Quality" in seen["messages"][0]["content"]
