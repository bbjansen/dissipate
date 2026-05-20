# SPDX-License-Identifier: AGPL-3.0-only
"""Periodic batch graph analysis — runs after every N observations.

Computes graph-wide metrics that require the full (or recent) edge set:
PageRank, eigenvector centrality, spectral properties, entropy features,
mutual information, clique detection, and cascade R₀.

Results are stored in the account_scores and graph_snapshots tables.
"""
from __future__ import annotations

import asyncio
import json
import time
from datetime import datetime, timezone

import asyncpg
import structlog

from .metrics import (
    compute_pagerank,
    compute_eigenvector_centrality,
    compute_spectral_properties,
)
from .information_theory import (
    posting_time_entropy,
    hashtag_entropy,
    mutual_information,
)
from .walk_analysis import detect_cliques, two_hop_clique_score
from .propagation import estimate_r0

log = structlog.get_logger()

# Run batch analysis every N processed observations
BATCH_INTERVAL = 50


async def run_batch_analysis(pool: asyncpg.Pool) -> dict:
    """Run full graph analysis on recent edges and account data.

    Returns a summary dict of computed metrics.
    """
    t0 = time.monotonic()
    log.info("batch_analysis_starting")

    async with pool.acquire() as conn:
        # Load recent edges (last 7 days)
        edge_rows = await conn.fetch("""
            SELECT source_platform_author_id as source,
                   target_platform_author_id as target,
                   edge_type, weight
            FROM edges
            WHERE created_at > NOW() - INTERVAL '7 days'
        """)

        edges = [dict(r) for r in edge_rows]

        if not edges:
            log.info("batch_analysis_no_edges")
            return {"status": "no_edges"}

        # ── PageRank ──
        pagerank = compute_pagerank(edges)

        # ── Eigenvector Centrality ──
        eigenvector = compute_eigenvector_centrality(edges)

        # ── Spectral Properties ──
        spectral = compute_spectral_properties(edges)

        # ── Clique Detection ──
        cliques = detect_cliques(edges, min_clique_size=3)

        # ── Per-Account Entropy Features ──
        # Fetch posting hours per account
        account_rows = await conn.fetch("""
            SELECT platform_author_id,
                   ARRAY_AGG(EXTRACT(HOUR FROM observed_at)::int) as hours,
                   ARRAY_AGG(h) as hashtags
            FROM observations
            LEFT JOIN LATERAL unnest(hashtags) AS h ON true
            WHERE observed_at > NOW() - INTERVAL '7 days'
              AND deleted_at IS NULL
            GROUP BY platform_author_id
            HAVING COUNT(*) >= 3
        """)

        entropy_scores = {}
        for row in account_rows:
            author_id = row["platform_author_id"]
            hours = row["hours"] or []
            tags = [t for t in (row["hashtags"] or []) if t is not None]
            entropy_scores[author_id] = {
                "posting_entropy": posting_time_entropy(hours),
                "hashtag_entropy": hashtag_entropy(tags),
                "post_count": len(hours),
            }

        # ── Store Results ──
        # Update account-level graph metrics
        updated = 0
        for author_id in set(list(pagerank.keys()) + list(eigenvector.keys())):
            pr = pagerank.get(author_id, 0.0)
            ev = eigenvector.get(author_id, 0.0)
            ent = entropy_scores.get(author_id, {})
            clique_score = two_hop_clique_score(edges, author_id)

            try:
                await conn.execute("""
                    UPDATE accounts SET
                        pagerank = $2,
                        eigenvector_centrality = $3,
                        posting_entropy = $4,
                        hashtag_entropy = $5,
                        clique_score = $6
                    WHERE platform_author_id = $1
                """,
                    author_id,
                    round(pr, 8),
                    round(ev, 8),
                    round(ent.get("posting_entropy", 0.0), 6),
                    round(ent.get("hashtag_entropy", 0.0), 6),
                    round(clique_score, 4),
                )
                updated += 1
            except Exception as exc:
                # Columns might not exist yet — log once and continue
                if "column" in str(exc) and "does not exist" in str(exc):
                    log.warning("graph_metric_columns_missing", error=str(exc))
                    break
                log.debug("account_metric_update_failed", author=author_id, error=str(exc))

        # Store graph snapshot for historical tracking
        snapshot = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "edge_count": len(edges),
            "node_count": len(set(e["source"] for e in edges) | set(e["target"] for e in edges)),
            "algebraic_connectivity": spectral.get("algebraic_connectivity", 0.0),
            "components": spectral.get("components", 0),
            "clique_count": len(cliques),
            "largest_clique_size": len(cliques[0]) if cliques else 0,
            "top_pagerank": sorted(pagerank.items(), key=lambda x: x[1], reverse=True)[:10],
            "accounts_with_entropy": len(entropy_scores),
        }

        try:
            await conn.execute("""
                INSERT INTO graph_snapshots (snapshot_data, created_at)
                VALUES ($1, NOW())
            """, json.dumps(snapshot))
        except Exception as exc:
            if "graph_snapshots" in str(exc) and "does not exist" in str(exc):
                # Auto-create the table
                await conn.execute("""
                    CREATE TABLE IF NOT EXISTS graph_snapshots (
                        id SERIAL PRIMARY KEY,
                        snapshot_data JSONB NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                """)
                await conn.execute("""
                    INSERT INTO graph_snapshots (snapshot_data, created_at)
                    VALUES ($1, NOW())
                """, json.dumps(snapshot))
            else:
                log.warning("snapshot_store_failed", error=str(exc))

    elapsed = time.monotonic() - t0
    log.info("batch_analysis_complete",
             elapsed_ms=int(elapsed * 1000),
             edges=len(edges),
             accounts_updated=updated,
             cliques=len(cliques),
             algebraic_connectivity=spectral.get("algebraic_connectivity", 0.0))

    return snapshot


async def ensure_graph_metric_columns(pool: asyncpg.Pool) -> None:
    """Add graph metric columns to accounts table if they don't exist."""
    columns = [
        ("pagerank", "double precision DEFAULT 0"),
        ("eigenvector_centrality", "double precision DEFAULT 0"),
        ("posting_entropy", "double precision DEFAULT 0"),
        ("hashtag_entropy", "double precision DEFAULT 0"),
        ("clique_score", "double precision DEFAULT 0"),
    ]
    async with pool.acquire() as conn:
        for col_name, col_type in columns:
            await conn.execute(f"""
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_name = 'accounts'
                          AND column_name = '{col_name}'
                    ) THEN
                        ALTER TABLE accounts ADD COLUMN {col_name} {col_type};
                    END IF;
                END $$;
            """)
    log.info("graph_metric_columns_ensured")
