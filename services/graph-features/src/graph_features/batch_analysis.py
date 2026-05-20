# SPDX-License-Identifier: AGPL-3.0-only
"""Hybrid batch graph analysis — SQL for 90%, Python for complex algorithms.

SQL handles: degree metrics, entity co-occurrence, campaign density, entity-campaign links
Python handles: PageRank, eigenvector centrality, spectral properties, clique detection, entropy
"""
from __future__ import annotations

import time

import asyncpg
import structlog

from .sql_metrics import (
    compute_account_degree_metrics,
    compute_entity_metrics,
    compute_campaign_metrics,
    compute_entity_campaign_links,
    ensure_sql_metric_columns,
)
from .metrics import (
    compute_pagerank,
    compute_eigenvector_centrality,
    compute_spectral_properties,
)
from .identity_resolution import update_identity_clusters
from .information_theory import posting_time_entropy, hashtag_entropy
from .walk_analysis import detect_cliques, two_hop_clique_score

log = structlog.get_logger()

BATCH_INTERVAL = 50
PYTHON_MIN_EDGES = 50  # Only run expensive Python algos if enough edges


async def run_batch_analysis(pool: asyncpg.Pool) -> dict:
    t0 = time.monotonic()
    log.info("batch_analysis_starting")
    results = {}

    # ── Phase 1: SQL metrics (fast, no data movement) ──
    try:
        results["accounts_updated"] = await compute_account_degree_metrics(pool)
    except Exception as exc:
        log.warning("sql_degree_failed", error=str(exc))

    try:
        results["entity_edges"] = await compute_entity_metrics(pool)
    except Exception as exc:
        log.warning("sql_entity_failed", error=str(exc))

    try:
        results["campaign_metrics"] = await compute_campaign_metrics(pool)
    except Exception as exc:
        log.warning("sql_campaign_failed", error=str(exc))

    try:
        results["entity_campaign_links"] = await compute_entity_campaign_links(pool)
    except Exception as exc:
        log.warning("sql_entity_campaign_failed", error=str(exc))

    try:
        results["identity_clusters_updated"] = await update_identity_clusters(pool)
    except Exception as exc:
        log.warning("identity_resolution_failed", error=str(exc))

    # ── Phase 2: Python algorithms (only if enough data) ──
    async with pool.acquire() as conn:
        edge_count = await conn.fetchval(
            "SELECT COUNT(*) FROM edges WHERE created_at > NOW() - INTERVAL '7 days'"
        )

    if edge_count >= PYTHON_MIN_EDGES:
        try:
            results.update(await _run_python_algorithms(pool))
        except Exception as exc:
            log.warning("python_algos_failed", error=str(exc))
    else:
        log.info("python_algos_skipped", edge_count=edge_count, min_required=PYTHON_MIN_EDGES)

    elapsed = time.monotonic() - t0
    log.info("batch_analysis_complete", elapsed_ms=int(elapsed * 1000), **results)
    return results


async def _run_python_algorithms(pool: asyncpg.Pool) -> dict:
    """Run expensive graph algorithms that require NetworkX.
    Only called when there are enough edges to warrant it."""
    import json
    from datetime import datetime, timezone

    async with pool.acquire() as conn:
        edge_rows = await conn.fetch("""
            SELECT source_platform_author_id as source,
                   target_platform_author_id as target,
                   edge_type, weight
            FROM edges
            WHERE created_at > NOW() - INTERVAL '7 days'
        """)
        edges = [dict(r) for r in edge_rows]

    if not edges:
        return {}

    results: dict = {}

    # PageRank + eigenvector (these need full graph)
    pagerank = compute_pagerank(edges)
    eigenvector = compute_eigenvector_centrality(edges)
    spectral = compute_spectral_properties(edges)
    cliques = detect_cliques(edges, min_clique_size=3)

    # Entropy per account
    async with pool.acquire() as conn:
        account_rows = await conn.fetch("""
            SELECT platform_author_id,
                   ARRAY_AGG(EXTRACT(HOUR FROM observed_at)::int) as hours
            FROM observations
            WHERE observed_at > NOW() - INTERVAL '7 days'
              AND deleted_at IS NULL
            GROUP BY platform_author_id
            HAVING COUNT(*) >= 3
        """)

    # Update account metrics
    updated = 0
    async with pool.acquire() as conn:
        for author_id in set(list(pagerank.keys()) + list(eigenvector.keys())):
            pr = pagerank.get(author_id, 0.0)
            ev = eigenvector.get(author_id, 0.0)
            cs = two_hop_clique_score(edges, author_id)
            try:
                await conn.execute("""
                    UPDATE accounts SET
                        pagerank = $2,
                        eigenvector_centrality = $3,
                        clique_score = $4
                    WHERE platform_author_id = $1
                """, author_id, round(pr, 8), round(ev, 8), round(cs, 4))
                updated += 1
            except Exception:
                break  # columns might not exist

        # Entropy updates
        for row in account_rows:
            hours = row["hours"] or []
            ent = posting_time_entropy(hours)
            try:
                await conn.execute("""
                    UPDATE accounts SET posting_entropy = $2
                    WHERE platform_author_id = $1
                """, row["platform_author_id"], round(ent, 6))
            except Exception:
                break

        # ACF/PACF bot-regularity detection
        from .autocorrelation import bot_regularity_score
        bot_regular_count = 0

        # Fetch posting intervals per account (consecutive observed_at differences)
        interval_rows = await conn.fetch("""
            SELECT platform_author_id,
                   ARRAY_AGG(
                       EXTRACT(EPOCH FROM observed_at)
                       ORDER BY observed_at
                   ) as timestamps_epoch
            FROM observations
            WHERE observed_at > NOW() - INTERVAL '7 days'
              AND deleted_at IS NULL
            GROUP BY platform_author_id
            HAVING COUNT(*) >= 16
        """)

        for row in interval_rows:
            ts_epochs = row["timestamps_epoch"] or []
            if len(ts_epochs) < 16:
                continue
            # Compute inter-post intervals in seconds
            intervals = [
                float(ts_epochs[i] - ts_epochs[i - 1])
                for i in range(1, len(ts_epochs))
                if ts_epochs[i] - ts_epochs[i - 1] > 0
            ]
            if len(intervals) < 15:
                continue
            regularity = bot_regularity_score(intervals)
            acf_lag1 = regularity["acf_lag1"]

            try:
                await conn.execute("""
                    UPDATE accounts SET acf_lag1 = $2
                    WHERE platform_author_id = $1
                """, row["platform_author_id"], round(acf_lag1, 6))
            except Exception:
                break  # column might not exist

            if regularity["is_regular"]:
                bot_regular_count += 1
                log.info("bot_regular_account_detected",
                         author_id=row["platform_author_id"],
                         acf_lag1=acf_lag1,
                         ar1_phi=regularity["ar1_phi"])

        if bot_regular_count > 0:
            log.warning("bot_regularity_summary",
                        regular_accounts=bot_regular_count,
                        total_evaluated=len(interval_rows))
        results["bot_regular_accounts"] = bot_regular_count

        # KL divergence — detect behavioral drift (account hijack/campaign pivot)
        from .information_theory import behavioral_drift
        drift_alerts = []
        for row in account_rows:
            hours = row["hours"] or []
            if len(hours) < 10:
                continue
            # Split into baseline (first half) and current (second half)
            mid = len(hours) // 2
            baseline = hours[:mid]
            current = hours[mid:]
            drift = behavioral_drift(baseline, current)
            if drift > 2.0:  # Significant drift threshold
                drift_alerts.append({
                    "author_id": row["platform_author_id"],
                    "drift_score": drift,
                })

        if drift_alerts:
            log.warning("behavioral_drift_detected", count=len(drift_alerts),
                       top_drift=max(d["drift_score"] for d in drift_alerts))

        # Store drift scores on accounts if column exists
        for alert in drift_alerts:
            try:
                await conn.execute("""
                    UPDATE accounts SET behavioral_drift = $2
                    WHERE platform_author_id = $1
                """, alert["author_id"], round(alert["drift_score"], 6))
            except Exception:
                break  # column might not exist

        results["drift_alerts"] = len(drift_alerts)

        # Mutual information — detect soft coordination between connected accounts
        from .information_theory import mutual_information

        # Get pairs of accounts that share edges
        edge_pairs = await conn.fetch("""
            SELECT DISTINCT source_platform_author_id as a, target_platform_author_id as b
            FROM edges
            WHERE edge_type = 'co_timing'
              AND created_at > NOW() - INTERVAL '7 days'
            LIMIT 200
        """)

        # Build hour lookup from account_rows
        hours_by_author = {row["platform_author_id"]: row["hours"] or [] for row in account_rows}

        high_mi_pairs = []
        for pair in edge_pairs:
            a_hours = hours_by_author.get(pair["a"], [])
            b_hours = hours_by_author.get(pair["b"], [])
            if len(a_hours) >= 5 and len(b_hours) >= 5:
                mi = mutual_information(a_hours, b_hours)
                if mi > 1.0:  # Significant coordination threshold
                    high_mi_pairs.append({
                        "account_a": pair["a"],
                        "account_b": pair["b"],
                        "mutual_info": mi,
                    })

        if high_mi_pairs:
            log.info("soft_coordination_detected", pairs=len(high_mi_pairs),
                    max_mi=max(p["mutual_info"] for p in high_mi_pairs))

        results["high_mi_pairs"] = len(high_mi_pairs)

        # Hashtag entropy per account
        try:
            hashtag_rows = await conn.fetch("""
                SELECT platform_author_id,
                       ARRAY_AGG(h) as hashtags
                FROM observations,
                     LATERAL unnest(hashtags) AS h
                WHERE observed_at > NOW() - INTERVAL '7 days'
                  AND deleted_at IS NULL
                  AND hashtags IS NOT NULL
                GROUP BY platform_author_id
                HAVING COUNT(*) >= 3
            """)

            from .information_theory import hashtag_entropy as compute_hashtag_entropy
            hashtag_updated = 0
            for row in hashtag_rows:
                tags = [t for t in (row["hashtags"] or []) if t]
                ent = compute_hashtag_entropy(tags)
                try:
                    await conn.execute("""
                        UPDATE accounts SET hashtag_entropy = $2
                        WHERE platform_author_id = $1
                    """, row["platform_author_id"], round(ent, 6))
                    hashtag_updated += 1
                except Exception:
                    break  # column might not exist

            results["hashtag_entropy_updated"] = hashtag_updated
        except Exception as exc:
            log.warning("hashtag_entropy_failed", error=str(exc))

        # Store snapshot
        snapshot = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "edge_count": len(edges),
            "node_count": len(set(e["source"] for e in edges) | set(e["target"] for e in edges)),
            "algebraic_connectivity": spectral.get("algebraic_connectivity", 0.0),
            "components": spectral.get("components", 0),
            "clique_count": len(cliques),
            "largest_clique_size": len(cliques[0]) if cliques else 0,
        }
        try:
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS graph_snapshots (
                    id SERIAL PRIMARY KEY,
                    snapshot_data JSONB NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            """)
            await conn.execute(
                "INSERT INTO graph_snapshots (snapshot_data) VALUES ($1)",
                json.dumps(snapshot),
            )
        except Exception as exc:
            log.debug("snapshot_failed", error=str(exc))

    results.update({
        "pagerank_nodes": len(pagerank),
        "eigenvector_nodes": len(eigenvector),
        "cliques": len(cliques),
        "algebraic_connectivity": spectral.get("algebraic_connectivity", 0.0),
        "python_accounts_updated": updated,
    })
    return results


async def ensure_graph_metric_columns(pool: asyncpg.Pool) -> None:
    """Ensure all graph metric columns exist on accounts table."""
    await ensure_sql_metric_columns(pool)
    columns = [
        ("pagerank", "double precision DEFAULT 0"),
        ("eigenvector_centrality", "double precision DEFAULT 0"),
        ("posting_entropy", "double precision DEFAULT 0"),
        ("hashtag_entropy", "double precision DEFAULT 0"),
        ("clique_score", "double precision DEFAULT 0"),
        ("identity_cluster_id", "text DEFAULT NULL"),
        ("acf_lag1", "double precision DEFAULT 0"),
    ]
    async with pool.acquire() as conn:
        for col_name, col_type in columns:
            await conn.execute(f"""
                DO $$ BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_name = 'accounts' AND column_name = '{col_name}'
                    ) THEN
                        ALTER TABLE accounts ADD COLUMN {col_name} {col_type};
                    END IF;
                END $$
            """)
    log.info("graph_metric_columns_ensured")
