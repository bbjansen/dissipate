# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Radar sentiment shift detection."""
from __future__ import annotations

import pytest


def test_detect_shift_positive_delta():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=0.7,
        baseline_sentiment=0.3,
        delta_threshold=0.3,
    )
    assert result is not None
    assert result["type"] == "sentiment_shift"
    assert result["direction"] == "positive"
    assert result["delta"] == pytest.approx(0.4)


def test_detect_shift_negative_delta():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=-0.2,
        baseline_sentiment=0.3,
        delta_threshold=0.3,
    )
    assert result is not None
    assert result["direction"] == "negative"
    assert result["delta"] == pytest.approx(-0.5)


def test_no_shift_below_threshold():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=0.35,
        baseline_sentiment=0.3,
        delta_threshold=0.3,
    )
    assert result is None


def test_exact_threshold_does_not_trigger():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=0.6,
        baseline_sentiment=0.3,
        delta_threshold=0.3,
    )
    # Exactly at threshold — does not trigger (must exceed, not equal)
    assert result is None


def test_custom_delta_threshold():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    # With lower threshold of 0.1, a 0.15 delta should trigger
    result = detect_sentiment_shift(
        current_sentiment=0.45,
        baseline_sentiment=0.3,
        delta_threshold=0.1,
    )
    assert result is not None
    assert result["delta"] == pytest.approx(0.15)


def test_shift_includes_confidence():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=0.9,
        baseline_sentiment=0.1,
        delta_threshold=0.3,
    )
    assert result is not None
    assert "confidence" in result
    assert 0.0 <= result["confidence"] <= 1.0


def test_none_current_returns_none():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=None,
        baseline_sentiment=0.3,
        delta_threshold=0.3,
    )
    assert result is None


def test_none_baseline_returns_none():
    from radar_worker.sentiment_detector import detect_sentiment_shift

    result = detect_sentiment_shift(
        current_sentiment=0.5,
        baseline_sentiment=None,
        delta_threshold=0.3,
    )
    assert result is None
