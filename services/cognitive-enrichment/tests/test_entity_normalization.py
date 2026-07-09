"""Entity type canonicalisation + name normalisation for dedup."""
from cognitive_worker.persistence import (
    _canonicalize_entity_type as ct,
    _normalize_name as nn,
)


def test_type_folds_to_canonical_set():
    assert ct("Person") == "person"
    assert ct("people") == "person"
    assert ct("gov") == "organization"
    assert ct("Organizations") == "organization"  # simple plural
    assert ct("nation state") == "nation_state"
    assert ct("spaceship") == "other"  # unknown -> other


def test_name_normalisation_merges_variants():
    canonical = "central bank"
    assert nn("The Central Bank") == canonical
    assert nn("Central  Bank") == canonical
    assert nn("central bank") == canonical


def test_name_strips_handle_and_hashtag_prefix():
    assert nn("@elonMusk") == "elonmusk"
    assert nn("#Election2024") == "election2024"
