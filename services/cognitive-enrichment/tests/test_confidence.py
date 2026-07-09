"""Confidence is certainty-based, never signal-presence-based."""
from cognitive_worker.cache import assess_confidence


def test_complete_clean_is_high():
    assert assess_confidence({"_complete": True, "_low_confidence": False}) == 0.85


def test_many_defaults_reduces_confidence():
    assert assess_confidence({"_complete": True, "_low_confidence": True}) == 0.55


def test_incomplete_is_low():
    assert assess_confidence({"_complete": False, "_low_confidence": False}) == 0.45


def test_incomplete_and_low_is_lowest():
    assert assess_confidence({"_complete": False, "_low_confidence": True}) == 0.15


def test_interesting_labels_do_not_raise_confidence():
    # A hallucinated tactic/coordination hint must NOT inflate confidence — the
    # old heuristic added +0.15 for each, extending the cache TTL of garbage.
    plain = assess_confidence({"_complete": False})
    with_labels = assess_confidence(
        {"_complete": False, "manipulation_tactics": ["rage_farming"], "coordination_hints": ["synced"]}
    )
    assert with_labels == plain
