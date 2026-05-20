# SPDX-License-Identifier: AGPL-3.0-only
"""Cascade propagation scoring using the SIR epidemiological model.

Estimates the basic reproduction number R0 for narrative cascades.
R0 > 1 means a campaign is growing (super-critical); R0 < 1 means it is
self-limiting and will die out without external amplification.  Cascade
velocity tracks how quickly new unique authors join the spread.

Based on research doc 019 — evenwicht Chapter 30.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from collections import defaultdict


def estimate_r0(
    cascade_events: list[dict],
    window_hours: float = 24.0,
) -> float:
    """Estimate basic reproduction number R0 from a cascade.

    Parameters
    ----------
    cascade_events:
        List of dicts with 'timestamp' (ISO string or datetime) and
        'author_id' (the account that spread the narrative).
    window_hours:
        Time window in hours used to define "active spreaders".

    Returns
    -------
    Estimated R0.
    R0 > 1 = campaign is growing.
    R0 < 1 = self-limiting.
    0.0 if insufficient data.
    """
    if len(cascade_events) < 3:
        return 0.0

    # Parse timestamps
    events = []
    for e in cascade_events:
        ts = e.get("timestamp")
        if isinstance(ts, str):
            ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        events.append({"ts": ts, "author": e.get("author_id", "")})

    events.sort(key=lambda x: x["ts"])

    window = timedelta(hours=window_hours)
    seen_authors: set[str] = set()
    r0_estimates: list[float] = []

    for i, event in enumerate(events):
        t = event["ts"]

        # Count active spreaders in the previous window
        active: set[str] = set()
        for prev in events[:i]:
            if t - prev["ts"] <= window:
                active.add(prev["author"])

        # This is a new adopter if we haven't seen this author before
        if event["author"] not in seen_authors:
            seen_authors.add(event["author"])
            if active:
                r0_estimates.append(1.0 / len(active))

    if not r0_estimates:
        return 0.0

    # R0 is the average per-adopter reproduction
    first_half_authors = set(
        e["author"] for e in events[: len(events) // 2]
    )
    r0 = len(r0_estimates) / max(1, len(first_half_authors))
    return round(r0, 4)


def cascade_velocity(
    cascade_events: list[dict],
    window_hours: float = 1.0,
) -> list[dict]:
    """Compute cascade velocity: new unique authors per time window.

    Parameters
    ----------
    cascade_events:
        List of dicts with 'timestamp' and 'author_id'.
    window_hours:
        Length of each time bucket in hours.

    Returns
    -------
    List of dicts with keys:
        window_start, window_end — ISO strings bounding the bucket.
        new_authors — count of first-time authors in this bucket.
        cumulative_authors — running total of unique authors.
    """
    if not cascade_events:
        return []

    events = []
    for e in cascade_events:
        ts = e.get("timestamp")
        if isinstance(ts, str):
            ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        events.append({"ts": ts, "author": e.get("author_id", "")})

    events.sort(key=lambda x: x["ts"])

    window = timedelta(hours=window_hours)
    start = events[0]["ts"]
    end = events[-1]["ts"]

    seen: set[str] = set()
    velocities: list[dict] = []
    current = start

    while current <= end:
        window_end = current + window
        new_in_window: set[str] = set()
        for e in events:
            if current <= e["ts"] < window_end and e["author"] not in seen:
                new_in_window.add(e["author"])

        seen.update(new_in_window)
        velocities.append(
            {
                "window_start": current.isoformat(),
                "window_end": window_end.isoformat(),
                "new_authors": len(new_in_window),
                "cumulative_authors": len(seen),
            }
        )
        current = window_end

    return velocities
