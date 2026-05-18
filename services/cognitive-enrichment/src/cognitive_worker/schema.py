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

for _name, _prop in ENRICHMENT_JSON_SCHEMA["properties"].items():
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


# --------------------------------------------------------------------------
# Public API
# --------------------------------------------------------------------------

def validate_enrichment(data: dict) -> dict:
    """Validate and normalize an LLM enrichment response.

    Returns the validated dict on success.
    Raises ``SchemaValidationError`` on any violation.
    """
    # Check required keys
    missing = _REQUIRED_KEYS - set(data.keys())
    if missing:
        raise SchemaValidationError(f"Missing required keys: {missing}")

    # Auto-correct common LLM confusion: narrative_sub value in narrative_category
    from .prompt import VALID_NARRATIVE_CATEGORIES, VALID_NARRATIVE_SUBS
    cat = data.get("narrative_category")
    if cat not in VALID_NARRATIVE_CATEGORIES and cat in VALID_NARRATIVE_SUBS:
        if not data.get("narrative_sub") or data.get("narrative_sub") == "none":
            data["narrative_sub"] = cat
        data["narrative_category"] = "other"

    # Validate each field
    for name, kind, valid_values, min_items, max_items in _FIELD_RULES:
        val = data.get(name)

        if kind == "enum":
            # Normalize hyphens to underscores — LLMs often use hyphens
            if isinstance(val, str) and "-" in val:
                normalized = val.replace("-", "_")
                if normalized in valid_values:
                    data[name] = normalized
                    val = normalized
            if val not in valid_values:
                raise SchemaValidationError(
                    f"Invalid {name}: {val!r}. Must be one of {valid_values}"
                )

        elif kind == "enum_array":
            if not isinstance(val, list):
                raise SchemaValidationError(f"{name} must be a list")
            if len(val) < min_items:
                raise SchemaValidationError(
                    f"{name} must have at least {min_items} item(s)"
                )
            if len(val) > max_items:
                raise SchemaValidationError(
                    f"{name} must have at most {max_items} item(s)"
                )
            for i, item in enumerate(val):
                # Normalize hyphens to underscores
                if isinstance(item, str) and "-" in item:
                    normalized = item.replace("-", "_")
                    if normalized in valid_values:
                        val[i] = normalized
                        item = normalized
                if item not in valid_values:
                    raise SchemaValidationError(
                        f"Invalid {name} value: {item!r}. Must be one of {valid_values}"
                    )

        elif kind == "string_array":
            if not isinstance(val, list):
                raise SchemaValidationError(f"{name} must be a list")
            # Truncate gracefully instead of rejecting — LLMs often exceed limits
            if len(val) > max_items:
                data[name] = val[:max_items]
                val = data[name]
            for item in val:
                if not isinstance(item, str):
                    raise SchemaValidationError(
                        f"All items in {name} must be strings, got {type(item)}"
                    )

        elif kind == "string":
            # Auto-coerce non-string values — LLMs return null, lists, ints
            if val is None:
                data[name] = ""
            elif isinstance(val, list):
                data[name] = ", ".join(str(v) for v in val) if val else ""
            elif not isinstance(val, str):
                data[name] = str(val)

    return data
