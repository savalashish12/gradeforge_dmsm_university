"""LangGraph evaluator (Phase 4): parse -> embed -> retrieve -> score x2 -> verify.

Nodes are thin wrappers over app.services.* (pure, individually tested).
The graph only wires order + the verify conditional edge. No DB here —
the runner (services/pipeline.py) preloads file_path + rubric and persists
results after invoke(). Tests monkeypatch scorer/embedder; Groq is never
touched unless score_with_temperature really executes.
"""
from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.services import embedder, parser, retriever, scorer, synthesizer, verifier


class EvalState(TypedDict, total=False):
    file_path: str
    rubric: dict  # {criteria: [{criteria_id, name, max_score, weight, description, embedding?}]}
    chunks: list[str]
    chunk_embeddings: list[list[float]]
    rag_context: list[dict]
    run_1: list[dict]
    run_2: list[dict]
    consistency_flag: bool
    consistency_deltas: list[dict]
    final_feedback: list[dict] | None


def _parse(state: EvalState) -> dict:
    chunks = parser.parse_document(state["file_path"])
    return {"chunks": [c["text"] for c in chunks]}


def _embed(state: EvalState) -> dict:
    return {"chunk_embeddings": embedder.embed_texts(state["chunks"])}


def _retrieve(state: EvalState) -> dict:
    return {"rag_context": retriever.retrieve_context(
        state["rubric"]["criteria"], state["chunks"], state["chunk_embeddings"])}


def _excerpts(state: EvalState) -> list[str]:
    seen: list[str] = []
    for e in state.get("rag_context", []):
        if e["chunk_text"] not in seen:
            seen.append(e["chunk_text"])
    return seen


def _score_1(state: EvalState) -> dict:
    return {"run_1": scorer.score_with_temperature(
        state["rubric"], state["chunks"], [], temperature=0.0, excerpts=_excerpts(state))}


def _score_2(state: EvalState) -> dict:
    return {"run_2": scorer.score_with_temperature(
        state["rubric"], state["chunks"], [], temperature=0.3, excerpts=_excerpts(state))}


def _verify(state: EvalState) -> dict:
    return verifier.verify(state["run_1"], state["run_2"])


def _synthesize(state: EvalState) -> dict:
    return {"final_feedback": synthesizer.synthesize(state["run_1"], state["run_2"])}


def build_evaluator_graph():
    graph = StateGraph(EvalState)
    graph.add_node("parse", _parse)
    graph.add_node("embed", _embed)
    graph.add_node("retrieve", _retrieve)
    graph.add_node("score_1", _score_1)
    graph.add_node("score_2", _score_2)
    graph.add_node("verify", _verify)
    graph.add_node("synthesize", _synthesize)

    graph.set_entry_point("parse")
    graph.add_edge("parse", "embed")
    graph.add_edge("embed", "retrieve")
    graph.add_edge("retrieve", "score_1")
    graph.add_edge("score_1", "score_2")
    graph.add_edge("score_2", "verify")
    graph.add_conditional_edges(
        "verify",
        lambda s: "flagged" if s["consistency_flag"] else "consistent",
        {"flagged": END, "consistent": "synthesize"},
    )
    graph.add_edge("synthesize", END)
    return graph.compile()
