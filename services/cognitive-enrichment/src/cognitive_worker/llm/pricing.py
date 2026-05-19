# SPDX-License-Identifier: AGPL-3.0-only
"""LLM pricing configuration and cost calculation."""
from __future__ import annotations

from dataclasses import dataclass

# USD per 1M tokens — sourced from official pricing (May 2026)
PRICING: dict[str, dict[str, float]] = {
    "claude-sonnet-4":        {"input": 3.00,  "output": 15.00},
    "claude-opus-4":          {"input": 5.00,  "output": 25.00},
    "claude-haiku-4":         {"input": 1.00,  "output": 5.00},
    "gpt-4.1-nano":           {"input": 0.10,  "output": 0.40},
    "gpt-4.1-mini":           {"input": 0.40,  "output": 1.60},
    "text-embedding-3-small": {"input": 0.02,  "output": 0.00},
    "text-embedding-3-large": {"input": 0.13,  "output": 0.00},
}

# Flat-rate providers: real_cost = 0, imputed_cost = API rate equivalent
FLAT_RATE_PROVIDERS: set[str] = {
    "claude/sonnet-4",
    "claude/opus-4",
    "claude/haiku-4",
}


@dataclass(frozen=True, slots=True)
class LLMResult:
    """Structured result from an LLM call."""
    text: str
    input_tokens: int
    output_tokens: int
    model: str


def calculate_costs(
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
) -> tuple[float, float]:
    """Return (real_cost_usd, imputed_cost_usd)."""
    prices = PRICING.get(model, {"input": 0.0, "output": 0.0})
    imputed = (
        input_tokens * prices["input"] / 1_000_000
        + output_tokens * prices["output"] / 1_000_000
    )
    real = 0.0 if provider in FLAT_RATE_PROVIDERS else imputed
    return real, imputed
