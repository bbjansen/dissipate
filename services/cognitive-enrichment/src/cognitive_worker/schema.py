# SPDX-License-Identifier: AGPL-3.0-only
"""Schema validation for LLM enrichment responses."""
from __future__ import annotations

from .prompt import (
    VALID_EMOTIONAL_VALENCES,
    VALID_NARRATIVE_CATEGORIES,
    VALID_SENTIMENTS,
    VALID_TONE_LABELS,
)


class SchemaValidationError(Exception):
    """Raised when an LLM response does not conform to the enrichment schema."""


def validate_enrichment(data: dict) -> dict:
    """Validate and normalize an LLM enrichment response.

    Returns the validated dict on success.
    Raises ``SchemaValidationError`` on any violation.
    """
    _require_keys(data)
    _validate_narrative_category(data)
    _validate_emotional_valence(data)
    _validate_sentiment(data)
    _validate_tone_labels(data)
    _validate_string_arrays(data)
    _validate_string_fields(data)
    return data


def _require_keys(data: dict) -> None:
    required = {
        "narrative_category",
        "emotional_valence",
        "cc_sentiment",
        "tone_labels",
        "authenticity_signals",
        "key_claims",
        "cc_who",
        "cc_what",
        "cc_about_whom",
        "cc_citing",
    }
    missing = required - set(data.keys())
    if missing:
        raise SchemaValidationError(f"Missing required keys: {missing}")


def _validate_narrative_category(data: dict) -> None:
    val = data.get("narrative_category")
    if val not in VALID_NARRATIVE_CATEGORIES:
        raise SchemaValidationError(
            f"Invalid narrative_category: {val!r}. "
            f"Must be one of {VALID_NARRATIVE_CATEGORIES}"
        )


def _validate_emotional_valence(data: dict) -> None:
    val = data.get("emotional_valence")
    if val not in VALID_EMOTIONAL_VALENCES:
        raise SchemaValidationError(
            f"Invalid emotional_valence: {val!r}. "
            f"Must be one of {VALID_EMOTIONAL_VALENCES}"
        )


def _validate_sentiment(data: dict) -> None:
    val = data.get("cc_sentiment")
    if val not in VALID_SENTIMENTS:
        raise SchemaValidationError(
            f"Invalid cc_sentiment: {val!r}. "
            f"Must be one of {VALID_SENTIMENTS}"
        )


def _validate_tone_labels(data: dict) -> None:
    labels = data.get("tone_labels")
    if not isinstance(labels, list) or len(labels) == 0:
        raise SchemaValidationError("tone_labels must be a non-empty list")
    for label in labels:
        if label not in VALID_TONE_LABELS:
            raise SchemaValidationError(
                f"Invalid tone label: {label!r}. "
                f"Must be one of {VALID_TONE_LABELS}"
            )


def _validate_string_arrays(data: dict) -> None:
    for key in ("authenticity_signals", "key_claims"):
        val = data.get(key)
        if not isinstance(val, list):
            raise SchemaValidationError(f"{key} must be a list")
        for item in val:
            if not isinstance(item, str):
                raise SchemaValidationError(
                    f"All items in {key} must be strings, got {type(item)}"
                )


def _validate_string_fields(data: dict) -> None:
    for key in ("cc_who", "cc_what", "cc_about_whom", "cc_citing"):
        val = data.get(key)
        if not isinstance(val, str):
            raise SchemaValidationError(f"{key} must be a string, got {type(val)}")
