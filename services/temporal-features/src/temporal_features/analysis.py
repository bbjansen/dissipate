# SPDX-License-Identifier: AGPL-3.0-only
"""Pure-function temporal analysis logic.

Computes inter-post intervals, entropy, z-scores, burst detection,
and cascade propagation metrics.
These functions are deterministic given their inputs and have no side effects,
making them straightforward to test.
"""
from __future__ import annotations

import math
from collections import defaultdict
from datetime import datetime
from typing import Any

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

    # Sliding window with two pointers — O(n) instead of O(n^2).
    left = 0
    for right in range(len(timestamps)):
        while (timestamps[right] - timestamps[left]).total_seconds() > burst_window_s:
            left += 1
        count = right - left + 1
        if count >= burst_count:
            burst_intervals = []
            for k in range(left + 1, right + 1):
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


def compute_cascade_metrics(
    observations: list[dict[str, Any]],
    origins: list[dict[str, Any]],
) -> dict[str, float]:
    """Compute cascade propagation metrics from observations.

    Builds propagation trees from repost chains and computes:
      - depth:  average depth of the account's reposts in their cascade trees
      - width:  average max breadth (reposts at any single hop) across trees
      - speed:  average seconds between hops (how fast cascades spread)
      - viral_coefficient: average number of child reposts per parent node

    Parameters
    ----------
    observations:
        List of dicts with keys: observation_id, platform_author_id,
        repost_of_id (None if original), platform_post_id, observed_at.
    origins:
        List of dicts with keys: platform_post_id, platform_author_id,
        observed_at. These are the original posts referenced by repost_of_id.

    Returns
    -------
    Dict with cascade_depth_avg and cascade_speed_avg.
    Returns zeroes when no repost relationships are found.
    """
    # Only consider observations that are reposts/quotes
    reposts = [o for o in observations if o.get("repost_of_id")]
    if not reposts:
        return {"cascade_depth_avg": 0.0, "cascade_speed_avg": 0.0}

    # Build a lookup of original post timestamps by platform_post_id
    origin_map: dict[str, datetime] = {}
    for orig in origins:
        pid = orig["platform_post_id"]
        ts = orig["observed_at"]
        # Keep earliest timestamp if duplicates exist
        if pid not in origin_map or ts < origin_map[pid]:
            origin_map[pid] = ts

    # Also index our own observations by platform_post_id for intra-set chains
    obs_map: dict[str, dict[str, Any]] = {}
    for o in observations:
        pid = o["platform_post_id"]
        if pid not in obs_map:
            obs_map[pid] = o

    # Build adjacency list: parent_post_id -> list of child observations
    children: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in reposts:
        children[r["repost_of_id"]].append(r)

    # Trace each repost to compute its depth and hop speed
    depths: list[int] = []
    speeds: list[float] = []
    widths: list[int] = []

    # Find all cascade roots (posts that are reposted but not themselves reposts)
    all_parent_ids = set(children.keys())
    repost_post_ids = {r["platform_post_id"] for r in reposts}
    root_ids = all_parent_ids - repost_post_ids

    # Also add any parent that exists in origins but not as a repost in our set
    for pid in all_parent_ids:
        if pid in origin_map:
            root_ids.add(pid)

    # If we can't identify roots, use all parent IDs as approximate roots
    if not root_ids:
        root_ids = all_parent_ids

    for root_id in root_ids:
        # BFS through the cascade tree
        level_nodes: list[str] = [root_id]
        depth = 0
        level_widths: list[int] = []

        # Get root timestamp
        root_ts = origin_map.get(root_id)
        if not root_ts and root_id in obs_map:
            root_ts = obs_map[root_id]["observed_at"]

        prev_level_ts = root_ts

        while level_nodes:
            next_level: list[str] = []
            level_timestamps: list[datetime] = []
            for node_id in level_nodes:
                for child in children.get(node_id, []):
                    next_level.append(child["platform_post_id"])
                    level_timestamps.append(child["observed_at"])

            if not next_level:
                break

            depth += 1
            level_widths.append(len(next_level))

            # Compute hop speed for this level
            if prev_level_ts and level_timestamps:
                avg_child_ts = sum(
                    t.timestamp() for t in level_timestamps
                ) / len(level_timestamps)
                hop_seconds = avg_child_ts - prev_level_ts.timestamp()
                if hop_seconds > 0:
                    speeds.append(hop_seconds)
                prev_level_ts = datetime.fromtimestamp(
                    avg_child_ts, tz=prev_level_ts.tzinfo
                )

            level_nodes = next_level

        if depth > 0:
            depths.append(depth)
        if level_widths:
            widths.append(max(level_widths))

    cascade_depth_avg = float(np.mean(depths)) if depths else 0.0
    cascade_speed_avg = float(np.mean(speeds)) if speeds else 0.0

    return {
        "cascade_depth_avg": round(cascade_depth_avg, 4),
        "cascade_speed_avg": round(cascade_speed_avg, 4),
    }
