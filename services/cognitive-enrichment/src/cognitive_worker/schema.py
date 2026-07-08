# SPDX-License-Identifier: AGPL-3.0-only
"""Schema validation for LLM enrichment responses.

Table-driven: each field is declared once with its type, valid values,
and array bounds. No per-field boilerplate functions.
"""
from __future__ import annotations

from .prompt import ENRICHMENT_JSON_SCHEMA


class SchemaValidationError(Exception):
    """Raised when an LLM response does not conform to the enrichment schema."""


# --------------------------------------------------------------------------
# Build validation table from the JSON schema
# --------------------------------------------------------------------------

_REQUIRED_KEYS: set[str] = set(ENRICHMENT_JSON_SCHEMA["required"])

# (field_name, field_kind, valid_values, min_items, max_items)
# field_kind: "enum" | "enum_array" | "string" | "string_array"
_FIELD_RULES: list[tuple[str, str, set[str] | None, int, int]] = []

_SKIP_AUTO_VALIDATE = {"extracted_entities"}  # validated manually

for _name, _prop in ENRICHMENT_JSON_SCHEMA["properties"].items():
    if _name in _SKIP_AUTO_VALIDATE:
        continue
    if _prop["type"] == "array":
        _items = _prop.get("items", {})
        _min = _prop.get("minItems", 0)
        _max = _prop.get("maxItems", 99)
        if "enum" in _items:
            _FIELD_RULES.append((_name, "enum_array", set(_items["enum"]), _min, _max))
        else:
            _FIELD_RULES.append((_name, "string_array", None, _min, _max))
    elif "enum" in _prop:
        _FIELD_RULES.append((_name, "enum", set(_prop["enum"]), 0, 0))
    else:
        _FIELD_RULES.append((_name, "string", None, 0, 0))

# Entity type/role are free-text — accept any string value from Claude.
# The full raw LLM response is stored in enrichment_raw JSONB for search/ETL.


# --------------------------------------------------------------------------
# Public API
# --------------------------------------------------------------------------

def validate_enrichment(data: dict) -> dict:
    """Validate and normalize an LLM enrichment response.

    Returns the validated dict on success.
    Raises ``SchemaValidationError`` on any violation.
    """
    # Check required keys — warn but don't reject (split prompts may not fill all fields)
    missing = _REQUIRED_KEYS - set(data.keys())
    if missing:
        # Fill missing keys with safe defaults rather than rejecting
        from .prompt import TRIAGE_DEFAULTS
        for key in missing:
            if key in TRIAGE_DEFAULTS:
                data[key] = TRIAGE_DEFAULTS[key]
            elif key == "extracted_entities":
                data[key] = []
            else:
                data[key] = "unknown"

    # Auto-correct: if narrative_topic value appears in narrative_domain slot
    from .prompt import VALID_NARRATIVE_DOMAINS, VALID_NARRATIVE_TOPICS
    domain = data.get("narrative_domain")
    if domain not in VALID_NARRATIVE_DOMAINS:
        # Try to salvage — if it looks like a topic, set domain to "other"
        if domain in VALID_NARRATIVE_TOPICS:
            data["narrative_topic"] = domain
            data["narrative_domain"] = "other"
        else:
            data["narrative_domain"] = "other"

    # Validate each field
    for name, kind, valid_values, min_items, max_items in _FIELD_RULES:
        val = data.get(name)

        if kind == "enum":
            if isinstance(val, str):
                val = val.strip().replace("-", "_").replace(" ", "_").lower()
                data[name] = val
            # If value not in enum, use a NEUTRAL default instead of rejecting.
            # Falling back to sorted(valid_values)[0] picked the alphabetically
            # first value (e.g. narrative_topic -> "ai_doom"), which reads as a
            # real, confident classification when the model actually failed or
            # returned an out-of-enum topic. Prefer an explicit neutral marker.
            if val not in valid_values:
                data[name] = next(
                    (
                        neutral
                        for neutral in ("none", "other", "unclassified", "unspecified", "unknown", "na")
                        if neutral in valid_values
                    ),
                    sorted(valid_values)[0],
                )

        elif kind == "enum_array":
            if not isinstance(val, list):
                val = [val] if isinstance(val, str) else ["none"]
                data[name] = val
            # Truncate gracefully instead of rejecting
            if len(val) > max_items:
                val = val[:max_items]
                data[name] = val
            cleaned = []
            for item in val:
                if isinstance(item, str):
                    item = item.strip().replace("-", "_").replace(" ", "_").lower()
                if item in (valid_values or set()):
                    cleaned.append(item)
                # Skip invalid values silently — LLMs hallucinate enum values
            data[name] = cleaned if cleaned else ["none"] if valid_values and "none" in valid_values else cleaned

        elif kind == "string_array":
            # Coerce gracefully instead of rejecting — LLMs (especially smaller
            # local models) return a bare string, null, or dict here. Mirror the
            # enum_array handling so one malformed field never fails the whole
            # enrichment and defaults all 52 fields.
            if not isinstance(val, list):
                val = [val] if isinstance(val, str) and val.strip() else []
                data[name] = val
            # Truncate gracefully instead of rejecting — LLMs often exceed limits
            if len(val) > max_items:
                val = val[:max_items]
                data[name] = val
            # Coerce items to strings instead of rejecting
            data[name] = [item if isinstance(item, str) else str(item) for item in val]

        elif kind == "string":
            # Auto-coerce non-string values — LLMs return null, lists, ints
            if val is None:
                data[name] = ""
            elif isinstance(val, list):
                data[name] = ", ".join(str(v) for v in val) if val else ""
            elif not isinstance(val, str):
                data[name] = str(val)

    # Validate extracted_entities (array of objects) — type/role are free-text
    entities = data.get("extracted_entities", [])
    if not isinstance(entities, list):
        data["extracted_entities"] = []
    else:
        valid = []
        for ent in entities[:8]:
            if not isinstance(ent, dict):
                continue
            name = ent.get("name")
            etype = ent.get("type", "unknown").replace("-", "_").replace(" ", "_").lower()
            role = ent.get("role", "mentioned").replace("-", "_").replace(" ", "_").lower()
            if not name or not isinstance(name, str):
                continue
            valid.append({"name": name, "type": etype, "role": role})
        data["extracted_entities"] = valid

    return data
