# SPDX-License-Identifier: AGPL-3.0-only
"""Sentiment shift detection for Radar watchlist items.

Compares the current average sentiment for a tracked topic against a
rolling 24h baseline. A shift is detected when the absolute delta exceeds
the configured threshold (default: 0.3).
"""
from __future__ import annotations

from typing import Any, Optional


def detect_sentiment_shift(
    current_sentiment: Optional[float],
    baseline_sentiment: Optional[float],
    delta_threshold: float = 0.3,
) -> dict[str, Any] | None:
    """Detect a sentiment shift.

    Returns a detection dict if the absolute delta between current and baseline
    sentiment exceeds delta_threshold. Returns None otherwise.

    Args:
        current_sentiment: Average sentiment in the recent window (e.g. last 15 min).
        baseline_sentiment: Rolling 24h average sentiment.
        delta_threshold: Minimum absolute delta to trigger (default 0.3).
    """
    if current_sentiment is None or baseline_sentiment is None:
        return None

    delta = current_sentiment - baseline_sentiment

    if abs(delta) <= delta_threshold:
        return None

    direction = "positive" if delta > 0 else "negative"
    # Confidence scales from 0 at threshold to 1 at 2x threshold
    confidence = min(1.0, (abs(delta) - delta_threshold) / delta_threshold)

    return {
        "type": "sentiment_shift",
        "direction": direction,
        "delta": delta,
        "current_sentiment": current_sentiment,
        "baseline_sentiment": baseline_sentiment,
        "delta_threshold": delta_threshold,
        "confidence": confidence,
    }
