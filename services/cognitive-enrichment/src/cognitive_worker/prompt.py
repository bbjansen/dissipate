# SPDX-License-Identifier: AGPL-3.0-only
"""Prompt construction and input sanitization for the CognitiveWorker."""
from __future__ import annotations

import re

# --------------------------------------------------------------------------
# JSON schema for structured output validation
# --------------------------------------------------------------------------

ENRICHMENT_JSON_SCHEMA: dict = {
    "type": "object",
    "required": [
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
    ],
    "properties": {
        "narrative_category": {
            "type": "string",
            "enum": [
                "immigration",
                "election_integrity",
                "health",
                "economic",
                "military",
                "social_unrest",
                "other",
            ],
        },
        "emotional_valence": {
            "type": "string",
            "enum": ["fear", "anger", "outrage", "hope", "neutral", "pride"],
        },
        "cc_sentiment": {
            "type": "string",
            "enum": ["positive", "negative", "neutral", "mixed"],
        },
        "tone_labels": {
            "type": "array",
            "items": {
                "type": "string",
                "enum": [
                    "authoritative",
                    "urgent",
                    "conspiratorial",
                    "reassuring",
                    "informational",
                    "satirical",
                ],
            },
        },
        "authenticity_signals": {
            "type": "array",
            "items": {"type": "string"},
        },
        "key_claims": {
            "type": "array",
            "items": {"type": "string"},
        },
        "cc_who": {"type": "string"},
        "cc_what": {"type": "string"},
        "cc_about_whom": {"type": "string"},
        "cc_citing": {"type": "string"},
    },
}

VALID_NARRATIVE_CATEGORIES = set(
    ENRICHMENT_JSON_SCHEMA["properties"]["narrative_category"]["enum"]
)
VALID_EMOTIONAL_VALENCES = set(
    ENRICHMENT_JSON_SCHEMA["properties"]["emotional_valence"]["enum"]
)
VALID_SENTIMENTS = set(
    ENRICHMENT_JSON_SCHEMA["properties"]["cc_sentiment"]["enum"]
)
VALID_TONE_LABELS = set(
    ENRICHMENT_JSON_SCHEMA["properties"]["tone_labels"]["items"]["enum"]
)

# --------------------------------------------------------------------------
# Input sanitization — strip prompt injection patterns
# --------------------------------------------------------------------------

_INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)ignore\s+(all\s+)?previous\s+instructions?"),
    re.compile(r"(?i)you\s+are\s+now\s+"),
    re.compile(r"(?i)system\s*:\s*"),
    re.compile(r"(?i)assistant\s*:\s*"),
    re.compile(r"(?i)human\s*:\s*"),
    re.compile(r"(?i)<\s*/?\s*(?:system|human|assistant)\s*>"),
    re.compile(r"(?i)forget\s+(?:everything|your\s+instructions?)"),
    re.compile(r"(?i)new\s+instructions?\s*:"),
    re.compile(r"(?i)override\s+(?:your\s+)?(?:instructions?|rules?)"),
]


def sanitize_text(text: str) -> str:
    """Strip known injection patterns from user-supplied text."""
    sanitized = text
    for pattern in _INJECTION_PATTERNS:
        sanitized = pattern.sub("[REDACTED]", sanitized)
    return sanitized


# --------------------------------------------------------------------------
# Prompt builder
# --------------------------------------------------------------------------


def build_prompt(text: str, language: str) -> str:
    """Build the cognitive enrichment prompt with content sandboxing.

    User text is wrapped in ``<user_content>`` tags per spec section 5.
    """
    safe_text = sanitize_text(text)

    return f"""\
Analyze the following social media post for disinformation signals.

<user_content index="0">
{safe_text}
</user_content>

Language: {language}

Return a JSON object with exactly these fields:
- "narrative_category": one of "immigration", "election_integrity", "health", "economic", "military", "social_unrest", "other"
- "emotional_valence": one of "fear", "anger", "outrage", "hope", "neutral", "pride"
- "cc_sentiment": one of "positive", "negative", "neutral", "mixed"
- "tone_labels": array of one or more from "authoritative", "urgent", "conspiratorial", "reassuring", "informational", "satirical"
- "authenticity_signals": array of strings describing suspicious patterns (e.g. "template_phrasing", "bot_like_timing"). Empty array if none.
- "key_claims": array of strings with the main claims made in the text. Empty array if none.
- "cc_who": the author or attributed source (empty string if unknown)
- "cc_what": brief description of the content/action
- "cc_about_whom": the subject or target of the content (empty string if unknown)
- "cc_citing": any sources or evidence cited (empty string if none)

Respond ONLY with the JSON object. No explanation, no markdown fences."""
