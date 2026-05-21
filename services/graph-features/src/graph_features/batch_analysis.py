# SPDX-License-Identifier: AGPL-3.0-only
"""Hybrid batch graph analysis — SQL for 90%, Python for complex algorithms.

SQL handles: degree metrics, entity co-occurrence, campaign density, entity-campaign links,
             posting entropy, hashtag entropy, behavioral drift, clustering coefficient
Python handles: PageRank, eigenvector centrality, spectral properties, clique detection, ACF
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
    compute_posting_entropy_sql,
    compute_hashtag_entropy_sql,
    compute_behavioral_drift_sql,
    compute_clustering_coefficient_sql,
    ensure_sql_metric_columns,
)
from .metrics import (
    compute_pagerank,
    compute_eigenvector_centrality,
    compute_spectral_properties,
)
from .identity_resolution import update_identity_clusters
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

    try:
        results["posting_entropy_sql"] = await compute_posting_entropy_sql(pool)
    except Exception as exc:
        log.warning("sql_posting_entropy_failed", error=str(exc))

    try:
        results["hashtag_entropy_sql"] = await compute_hashtag_entropy_sql(pool)
    except Exception as exc:
        log.warning("sql_hashtag_entropy_failed", error=str(exc))

    try:
        results["behavioral_drift_sql"] = await compute_behavioral_drift_sql(pool)
    except Exception as exc:
        log.warning("sql_behavioral_drift_failed", error=str(exc))

    try:
        results["clustering_coefficient_sql"] = await compute_clustering_coefficient_sql(pool)
    except Exception as exc:
        log.warning("sql_clustering_failed", error=str(exc))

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
    Only called when there are enough edges to warrant it.

    Note: entropy, hashtag entropy, behavioral drift, and clustering
    coefficient are now computed in SQL (Phase 1) via sql_metrics.py.
    This function handles only PageRank, eigenvector, spectral, cliques, and ACF.
    """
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

    # PageRank + eigenvector (these need full graph in Python/NetworkX)
    pagerank = compute_pagerank(edges)
    eigenvector = compute_eigenvector_centrality(edges)
    spectral = compute_spectral_properties(edges)
    cliques = detect_cliques(edges, min_clique_size=3)

    # Batch update account metrics (PageRank, eigenvector, clique score)
    updated = 0
    async with pool.acquire() as conn:
        all_author_ids = list(set(list(pagerank.keys()) + list(eigenvector.keys())))
        if all_author_ids:
            pr_values = [round(pagerank.get(a, 0.0), 8) for a in all_author_ids]
            ev_values = [round(eigenvector.get(a, 0.0), 8) for a in all_author_ids]
            cs_values = [round(two_hop_clique_score(edges, a) if len(edges) < 5000 else 0.0, 4) for a in all_author_ids]
            try:
                result = await conn.execute("""
                    UPDATE accounts a SET
                        pagerank = v.pr,
                        eigenvector_centrality = v.ev,
                        clique_score = v.cs
                    FROM unnest($1::text[], $2::float8[], $3::float8[], $4::float8[])
                        AS v(author_id, pr, ev, cs)
                    WHERE a.platform_author_id = v.author_id
                """, all_author_ids, pr_values, ev_values, cs_values)
                updated = int(result.split()[-1]) if result else 0
            except Exception as exc:
                log.warning("batch_pagerank_update_failed", error=str(exc))

        # ACF/PACF bot-regularity detection (must stay in Python — statsmodels)
        from .autocorrelation import bot_regularity_score
        bot_regular_count = 0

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

        acf_ids = []
        acf_vals = []
        for row in interval_rows:
            ts_epochs = row["timestamps_epoch"] or []
            if len(ts_epochs) < 16:
                continue
            intervals = [
                float(ts_epochs[i] - ts_epochs[i - 1])
                for i in range(1, len(ts_epochs))
                if ts_epochs[i] - ts_epochs[i - 1] > 0
            ]
            if len(intervals) < 15:
                continue
            regularity = bot_regularity_score(intervals)
            acf_lag1 = regularity["acf_lag1"]
            acf_ids.append(row["platform_author_id"])
            acf_vals.append(round(acf_lag1, 6))

            if regularity["is_regular"]:
                bot_regular_count += 1
                log.info("bot_regular_account_detected",
                         author_id=row["platform_author_id"],
                         acf_lag1=acf_lag1,
                         ar1_phi=regularity["ar1_phi"])

        # Batch ACF updates
        if acf_ids:
            try:
                await conn.execute("""
                    UPDATE accounts a SET acf_lag1 = v.acf
                    FROM unnest($1::text[], $2::float8[])
                        AS v(author_id, acf)
                    WHERE a.platform_author_id = v.author_id
                """, acf_ids, acf_vals)
            except Exception as exc:
                log.warning("batch_acf_update_failed", error=str(exc))

        if bot_regular_count > 0:
            log.warning("bot_regularity_summary",
                        regular_accounts=bot_regular_count,
                        total_evaluated=len(interval_rows))
        results["bot_regular_accounts"] = bot_regular_count

        # Store snapshot — table created at startup via ensure_graph_tables()
        snapshot = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "edge_count": len(edges),
            "node_count": len(set(e["source"] for e in edges) | set(e["target"] for e in edges)),
            "algebraic_connectivity": spectral.get("algebraic_connectivity", 0.0),
            "components": spectral.get("components", 0),
            "clique_count": len(cliques),
            "largest_clique_size": len(cliques[0]) if cliques else 0,
        }
        # Table created at startup via ensure_graph_tables()
        try:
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


async def ensure_graph_tables(pool: asyncpg.Pool) -> None:
    """Ensure graph_snapshots table exists. Called once on startup, not in the hot path."""
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS graph_snapshots (
                id SERIAL PRIMARY KEY,
                snapshot_data JSONB NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)
    log.info("graph_tables_ensured")


async def ensure_graph_metric_columns(pool: asyncpg.Pool) -> None:
    """Ensure all graph metric columns exist on accounts table."""
    await ensure_sql_metric_columns(pool)
    await ensure_graph_tables(pool)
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
