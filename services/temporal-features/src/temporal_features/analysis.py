# SPDX-License-Identifier: AGPL-3.0-only
"""Pure-function temporal analysis logic.

Computes inter-post intervals, entropy, z-scores, and burst detection.
These functions are deterministic given their inputs and have no side effects,
making them straightforward to test.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta

import numpy as np
from scipy.stats import entropy as scipy_entropy


def compute_intervals(timestamps: list[datetime]) -> list[float]:
    """Compute inter-post intervals in seconds from a sorted list of timestamps.

    Parameters
    ----------
    timestamps:
        Posting timestamps sorted in chronological order (oldest first).

    Returns
    -------
    List of intervals in seconds between consecutive posts.
    """
    if len(timestamps) < 2:
        return []
    intervals = []
    for i in range(1, len(timestamps)):
        delta = (timestamps[i] - timestamps[i - 1]).total_seconds()
        intervals.append(delta)
    return intervals


def compute_interval_entropy(intervals: list[float], num_bins: int = 20) -> float:
    """Compute Shannon entropy of the interval distribution.

    Discretises intervals into bins and computes entropy. Higher entropy
    indicates more uniform (less predictable) posting patterns.

    Parameters
    ----------
    intervals:
        Inter-post intervals in seconds.
    num_bins:
        Number of bins for the histogram.

    Returns
    -------
    Shannon entropy value.  Returns 0.0 for empty input.
    """
    if not intervals:
        return 0.0

    arr = np.array(intervals)
    counts, _ = np.histogram(arr, bins=num_bins, range=(0, max(arr.max(), 1.0)))
    total = counts.sum()
    if total == 0:
        return 0.0
    probabilities = counts / total
    probabilities = probabilities[probabilities > 0]
    return float(scipy_entropy(probabilities))


def compute_interval_zscore(
    current_interval: float,
    intervals: list[float],
    rolling_days: int = 30,
) -> float:
    """Compute z-score of the current interval against the rolling distribution.

    Uses the IQR-based method for robustness against outliers:
    z = (x - median) / IQR  where IQR = Q3 - Q1

    Parameters
    ----------
    current_interval:
        The most recent inter-post interval in seconds.
    intervals:
        Historical inter-post intervals.
    rolling_days:
        Not directly used for filtering here (caller should pre-filter),
        but documents the intent that intervals should be from this window.

    Returns
    -------
    Z-score value.  Returns 0.0 if insufficient data.
    """
    if len(intervals) < 3:
        return 0.0

    arr = np.array(intervals)
    q1, median, q3 = np.percentile(arr, [25, 50, 75])
    iqr = q3 - q1
    if iqr < 1e-9:
        return 0.0

    return float((current_interval - median) / iqr)


def detect_bursts(
    timestamps: list[datetime],
    burst_count: int = 5,
    burst_window_s: int = 60,
) -> float:
    """Detect burst windows and compute a burst score.

    A burst is defined as `burst_count` or more posts within
    `burst_window_s` seconds.

    Parameters
    ----------
    timestamps:
        Posting timestamps sorted chronologically (oldest first).
    burst_count:
        Minimum posts within the window to qualify as a burst.
    burst_window_s:
        Sliding window size in seconds.

    Returns
    -------
    burst_score: The maximum z-score magnitude of the burst interval,
    or 0.0 if no burst detected.
    """
    if len(timestamps) < burst_count:
        return 0.0

    intervals = compute_intervals(timestamps)
    if not intervals:
        return 0.0

    arr = np.array(intervals)
    # Use exponential smoothing for an adaptive baseline instead of raw median.
    # This adapts to genuine activity trends without over-reacting to short spikes.
    smoothed = exponential_smooth(intervals, alpha=0.3)
    baseline = float(smoothed[-1]) if smoothed else float(np.median(arr))
    iqr = float(np.percentile(arr, 75) - np.percentile(arr, 25))
    if iqr < 1e-9:
        iqr = 1.0

    max_burst_z = 0.0
    window = timedelta(seconds=burst_window_s)

    for i in range(len(timestamps)):
        count = 0
        for j in range(i, len(timestamps)):
            if (timestamps[j] - timestamps[i]) <= window:
                count += 1
            else:
                break
        if count >= burst_count:
            burst_intervals = []
            for k in range(i, min(i + count, len(timestamps))):
                if k > i:
                    delta = (timestamps[k] - timestamps[k - 1]).total_seconds()
                    burst_intervals.append(delta)
            if burst_intervals:
                avg_burst_interval = sum(burst_intervals) / len(burst_intervals)
                z = abs((avg_burst_interval - baseline) / iqr)
                max_burst_z = max(max_burst_z, z)

    return round(max_burst_z, 6)


def exponential_smooth(values: list[float], alpha: float = 0.3) -> list[float]:
    """Simple Exponential Smoothing (SES).

    y_hat(t+1) = alpha * y(t) + (1-alpha) * y_hat(t)
    Returns smoothed series. The smoothed baseline adapts to genuine
    activity trends without over-reacting to short spikes.
    """
    if not values:
        return []
    smoothed = [values[0]]
    for v in values[1:]:
        smoothed.append(alpha * v + (1 - alpha) * smoothed[-1])
    return smoothed


def compute_posting_regularity(intervals: list[float]) -> float:
    """Compute posting regularity as 1 / (1 + coefficient of variation).

    Values closer to 1.0 indicate highly regular posting patterns.
    Values closer to 0.0 indicate irregular posting.

    Returns 0.0 for empty input.
    """
    if not intervals:
        return 0.0

    arr = np.array(intervals)
    mean = arr.mean()
    if mean < 1e-9:
        return 1.0
    cv = arr.std() / mean
    return round(float(1.0 / (1.0 + cv)), 6)


def compute_avg_interval(intervals: list[float]) -> int:
    """Compute the average inter-post interval in whole seconds.

    Returns 0 for empty input.
    """
    if not intervals:
        return 0
    return int(round(sum(intervals) / len(intervals)))
