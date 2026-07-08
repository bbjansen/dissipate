# SPDX-License-Identifier: AGPL-3.0-only
"""Enrichment sub-call definitions for the small-LLM eval harness.

Mirrors the 6-way fan-out in
`services/cognitive-enrichment/src/cognitive_worker/enrichment.py` — the
question text is copied verbatim so the eval measures the real workload.
Each category adds a JSON Schema (used to constrain decoding via Ollama's
`format` field) and a validator (used to score schema-match even in the
unconstrained baseline).

If the worker's PROMPTS change, update this file to match.
"""
from __future__ import annotations

ENUM = "enum"
STR = "string"
STR_LIST = "string_list"
ENTITY_LIST = "entity_list"


# Per-category field specs: {field: ("enum", [values]) | ("string",) |
# ("string_list",) | ("entity_list",)}. Drives both the JSON Schema handed
# to the model and the post-hoc validator.
CATEGORIES = {
    "topic": {
        "question": (
            "What topic is this social media post about? Reply with ONLY this JSON:\n"
            '{"narrative_domain": "<health|election|economic|military|technology|'
            'climate|education|justice|identity|media|governance|other>", '
            '"narrative_topic": "<specific sub-topic>", '
            '"content_format": "<text_only|image_with_text|video_clip|meme|thread|poll>"}'
            "\n\nPost:\n"
        ),
        "fields": {
            "narrative_domain": (ENUM, [
                "health", "election", "economic", "military", "technology",
                "climate", "education", "justice", "identity", "media",
                "governance", "other",
            ]),
            "narrative_topic": (STR,),
            "content_format": (ENUM, [
                "text_only", "image_with_text", "video_clip", "meme", "thread", "poll",
            ]),
        },
    },
    "sentiment": {
        "question": (
            "What is the emotional tone of this post? Reply with ONLY this JSON:\n"
            '{"emotional_valence": "<fear|anger|outrage|hope|neutral|pride>", '
            '"cc_sentiment": "<positive|negative|neutral|mixed>", '
            '"tone_labels": ["<list of tones>"], '
            '"urgency_level": "<none|low|medium|high|extreme>"}'
            "\n\nPost:\n"
        ),
        "fields": {
            "emotional_valence": (ENUM, ["fear", "anger", "outrage", "hope", "neutral", "pride"]),
            "cc_sentiment": (ENUM, ["positive", "negative", "neutral", "mixed"]),
            "tone_labels": (STR_LIST,),
            "urgency_level": (ENUM, ["none", "low", "medium", "high", "extreme"]),
        },
    },
    "entities": {
        "question": (
            "Extract all named entities (people, organizations, countries, events, "
            "hashtags) from this post. Reply with ONLY this JSON:\n"
            '{"extracted_entities": [{"name": "...", "type": "...", "role": "..."}], '
            '"cc_who": "<who is speaking>", "cc_what": "<main message>", '
            '"cc_about_whom": "<who/what is discussed>", "cc_citing": "<sources cited>"}'
            "\n\nPost:\n"
        ),
        "fields": {
            "extracted_entities": (ENTITY_LIST,),
            "cc_who": (STR,),
            "cc_what": (STR,),
            "cc_about_whom": (STR,),
            "cc_citing": (STR,),
        },
    },
    "rhetoric": {
        "question": (
            "What persuasion or rhetorical techniques does this post use? Reply with "
            "ONLY this JSON:\n"
            '{"manipulation_tactics": ["<techniques or none>"], '
            '"key_claims": ["<factual claims made>"], '
            '"authenticity_signals": ["<signs of inauthenticity or empty if organic>"], '
            '"virality_indicators": ["<what makes it shareable>"], '
            '"call_to_action": "<what it asks readers to do or none>"}'
            "\n\nPost:\n"
        ),
        "fields": {
            "manipulation_tactics": (STR_LIST,),
            "key_claims": (STR_LIST,),
            # The field that failed validation in production
            # ("authenticity_signals must be a list") — a prime target.
            "authenticity_signals": (STR_LIST,),
            "virality_indicators": (STR_LIST,),
            "call_to_action": (STR,),
        },
    },
    "actor": {
        "question": (
            "Based on the writing style, what can you infer about the author? Reply "
            "with ONLY this JSON:\n"
            '{"language_quality": "<native|fluent|non_native|machine_translated|'
            'template|garbled>", "actor_sophistication": "<amateur|semi_organized|'
            'professional|institutional|state_grade>", "actor_resources": "<individual|'
            'small_group|funded_operation|institutional_backing|nation_state>", '
            '"author_age_range": "<teen|young_adult|adult|middle_aged|senior|unknown>", '
            '"geographic_signals": "<region or unknown>"}'
            "\n\nPost:\n"
        ),
        "fields": {
            "language_quality": (ENUM, [
                "native", "fluent", "non_native", "machine_translated", "template", "garbled",
            ]),
            "actor_sophistication": (ENUM, [
                "amateur", "semi_organized", "professional", "institutional", "state_grade",
            ]),
            "actor_resources": (ENUM, [
                "individual", "small_group", "funded_operation",
                "institutional_backing", "nation_state",
            ]),
            "author_age_range": (ENUM, [
                "teen", "young_adult", "adult", "middle_aged", "senior", "unknown",
            ]),
            "geographic_signals": (STR,),
        },
    },
    "threat": {
        "question": (
            "Does this post contain any safety concerns? Reply with ONLY this JSON:\n"
            '{"threat_level": "<none|implicit|veiled|explicit|actionable>", '
            '"harm_type": ["<harassment|doxxing|incitement|hate_speech|intimidation|none>"], '
            '"criminal_indicators": ["<any illegal activity references or none>"], '
            '"criminal_severity": "<none|ambient|coded|direct|imminent>", '
            '"coordination_hints": ["<signs of coordinated posting or none>"], '
            '"scam_indicators": ["<scam patterns or none>"]}'
            "\n\nPost:\n"
        ),
        "fields": {
            "threat_level": (ENUM, ["none", "implicit", "veiled", "explicit", "actionable"]),
            "harm_type": (STR_LIST,),
            "criminal_indicators": (STR_LIST,),
            "criminal_severity": (ENUM, ["none", "ambient", "coded", "direct", "imminent"]),
            "coordination_hints": (STR_LIST,),
            "scam_indicators": (STR_LIST,),
        },
    },
}

# Enum fields for value-accuracy scoring (vs a ground-truth model). Free-text
# and list fields are excluded — they have no single correct value, so
# agreement there needs semantic comparison, out of scope for the first pass.
ENUM_FIELDS = {
    cat: [f for f, spec in c["fields"].items() if spec[0] == ENUM]
    for cat, c in CATEGORIES.items()
}


def json_schema_for(category: str) -> dict:
    """Build a strict JSON Schema for a category, for Ollama `format`.

    Constrained decoding masks tokens against this grammar, guaranteeing
    structural validity + enum membership at sample time.
    """
    props: dict = {}
    for field, spec in CATEGORIES[category]["fields"].items():
        kind = spec[0]
        if kind == ENUM:
            props[field] = {"type": "string", "enum": spec[1]}
        elif kind == STR:
            props[field] = {"type": "string"}
        elif kind == STR_LIST:
            props[field] = {"type": "array", "items": {"type": "string"}}
        elif kind == ENTITY_LIST:
            props[field] = {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "type": {"type": "string"},
                        "role": {"type": "string"},
                    },
                    "required": ["name", "type", "role"],
                },
            }
    return {
        "type": "object",
        "properties": props,
        "required": list(CATEGORIES[category]["fields"].keys()),
    }


def validate(category: str, data: object) -> list[str]:
    """Return a list of schema-match errors ([] == valid).

    Checks the same invariants the production schema validator enforces:
    required keys present, enum values in range, list fields are lists,
    entity objects well-formed. This is what catches the real-world
    'authenticity_signals must be a list' failure.
    """
    errors: list[str] = []
    if not isinstance(data, dict):
        return [f"top-level not an object (got {type(data).__name__})"]
    for field, spec in CATEGORIES[category]["fields"].items():
        if field not in data:
            errors.append(f"missing field '{field}'")
            continue
        val = data[field]
        kind = spec[0]
        if kind == ENUM:
            if val not in spec[1]:
                errors.append(f"'{field}'={val!r} not in enum")
        elif kind == STR:
            if not isinstance(val, str):
                errors.append(f"'{field}' must be a string (got {type(val).__name__})")
        elif kind == STR_LIST:
            if not isinstance(val, list):
                errors.append(f"'{field}' must be a list (got {type(val).__name__})")
            elif not all(isinstance(x, str) for x in val):
                errors.append(f"'{field}' must be a list of strings")
        elif kind == ENTITY_LIST:
            if not isinstance(val, list):
                errors.append(f"'{field}' must be a list (got {type(val).__name__})")
            else:
                for i, ent in enumerate(val):
                    if not isinstance(ent, dict) or not {"name", "type", "role"} <= set(ent):
                        errors.append(f"'{field}[{i}]' missing name/type/role")
                        break
    return errors
