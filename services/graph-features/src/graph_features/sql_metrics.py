# SPDX-License-Identifier: AGPL-3.0-only
"""SQL-based graph metrics — computed directly in PostgreSQL.

For the 90% case: degree centrality, co-occurrence counts, entity stats,
campaign cohesion, account connectivity. No data leaves the DB.
"""
from __future__ import annotations

import asyncpg
import structlog

log = structlog.get_logger()


async def compute_account_profile_embeddings(pool: asyncpg.Pool) -> int:
    """Materialize each account's profile embedding as the centroid (mean) of
    its observations' text embeddings.

    Accounts have no free-text bio to embed, so their representation in the
    shared 384-d cosine space is the average of what they post. This gives
    account-level semantic similarity (accounts that post alike cluster), which
    the coordination/network features consume via pgvector. The centroid is not
    unit-normalized on purpose — cosine ops normalize internally.

    Returns the number of accounts updated.
    """
    async with pool.acquire() as conn:
        result = await conn.execute("""
            UPDATE accounts a SET
                profile_embedding = sub.centroid,
                updated_at = NOW()
            FROM (
                SELECT platform_author_id, AVG(embedding) AS centroid
                FROM observations
                WHERE embedding IS NOT NULL
                  AND deleted_at IS NULL
                GROUP BY platform_author_id
            ) sub
            WHERE a.platform_author_id = sub.platform_author_id
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_account_profile_embeddings", accounts_updated=count)
        return count


async def compute_account_degree_metrics(pool: asyncpg.Pool) -> int:
    """Compute degree centrality for all accounts directly in SQL.
    Updates accounts table. Returns count of accounts updated."""
    async with pool.acquire() as conn:
        result = await conn.execute("""
            WITH degree AS (
                SELECT author_id,
                       COUNT(DISTINCT edge_id) as total_edges,
                       COUNT(DISTINCT CASE WHEN edge_type = 'co_timing' THEN edge_id END) as co_timing_edges,
                       COUNT(DISTINCT CASE WHEN edge_type IN ('co_posts_url', 'co_posts_hashtag') THEN edge_id END) as co_content_edges
                FROM (
                    SELECT source_platform_author_id as author_id, id as edge_id, edge_type
                    FROM edges WHERE created_at > NOW() - INTERVAL '7 days'
                    UNION ALL
                    SELECT target_platform_author_id as author_id, id as edge_id, edge_type
                    FROM edges WHERE created_at > NOW() - INTERVAL '7 days'
                ) e
                GROUP BY author_id
            )
            UPDATE accounts a SET
                degree_centrality = d.total_edges,
                co_timing_degree = d.co_timing_edges,
                co_content_degree = d.co_content_edges
            FROM degree d
            WHERE a.platform_author_id = d.author_id
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_degree_metrics", accounts_updated=count)
        return count


async def compute_entity_metrics(pool: asyncpg.Pool) -> int:
    """Compute entity co-occurrence metrics directly in SQL.
    For each entity: total mentions, unique accounts mentioning it,
    co-occurring entities count, and top co-occurrences."""
    async with pool.acquire() as conn:
        # Entity mention stats
        await conn.execute("""
            WITH stats AS (
                SELECT em.entity_id,
                       COUNT(DISTINCT em.observation_id) as mention_count,
                       COUNT(DISTINCT o.platform_author_id) as unique_accounts,
                       MIN(o.observed_at) as first_seen,
                       MAX(o.observed_at) as last_seen
                FROM entity_mentions em
                JOIN observations o ON o.observation_id = em.observation_id
                WHERE o.deleted_at IS NULL
                GROUP BY em.entity_id
            )
            UPDATE entities e SET
                mention_count = s.mention_count,
                unique_accounts = s.unique_accounts,
                first_seen_at = s.first_seen,
                last_seen_at = s.last_seen
            FROM stats s
            WHERE e.entity_id = s.entity_id
        """)

        # Entity co-occurrence strength (top pairs)
        # This materializes the strongest entity-entity relationships
        result = await conn.execute("""
            INSERT INTO entity_edges (source_entity_id, target_entity_id, edge_type, weight, first_seen_at, last_seen_at)
            SELECT LEAST(em1.entity_id, em2.entity_id),
                   GREATEST(em1.entity_id, em2.entity_id),
                   'cooccurrence',
                   COUNT(DISTINCT em1.observation_id),
                   MIN(o.observed_at),
                   MAX(o.observed_at)
            FROM entity_mentions em1
            JOIN entity_mentions em2
                ON em1.observation_id = em2.observation_id
                AND em1.entity_id < em2.entity_id
            JOIN observations o ON o.observation_id = em1.observation_id
            WHERE o.deleted_at IS NULL
            GROUP BY LEAST(em1.entity_id, em2.entity_id), GREATEST(em1.entity_id, em2.entity_id)
            HAVING COUNT(DISTINCT em1.observation_id) >= 2
            ON CONFLICT (source_entity_id, target_entity_id, edge_type)
            DO UPDATE SET
                weight = EXCLUDED.weight,
                last_seen_at = EXCLUDED.last_seen_at
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_entity_metrics", entity_edges_upserted=count)
        return count


async def compute_campaign_metrics(pool: asyncpg.Pool) -> int:
    """Compute campaign cohesion metrics directly in SQL.
    For each campaign: internal edge density, member count,
    average coordination score, temporal span."""
    async with pool.acquire() as conn:
        # Campaign internal edge density
        result = await conn.execute("""
            WITH campaign_members AS (
                -- Member account ids live on cd_campaigns (the detection-layer
                -- row); the published `campaigns` view only keeps account_count.
                -- Join on campaigns.campaign_id = cd_campaigns.id.
                SELECT c.campaign_id,
                       unnest(d.member_account_ids) as member_id
                FROM campaigns c
                JOIN cd_campaigns d ON d.id = c.campaign_id
                WHERE c.status NOT IN ('archived', 'retracted')
                  AND d.member_account_ids IS NOT NULL
            ),
            campaign_edges AS (
                SELECT cm.campaign_id,
                       COUNT(*) as edge_count,
                       COUNT(DISTINCT e.source_platform_author_id) + COUNT(DISTINCT e.target_platform_author_id) as node_count
                FROM campaign_members cm
                JOIN edges e ON (
                    e.source_platform_author_id = cm.member_id
                    OR e.target_platform_author_id = cm.member_id
                )
                JOIN campaign_members cm2 ON (
                    cm2.campaign_id = cm.campaign_id
                    AND cm2.member_id = CASE
                        WHEN e.source_platform_author_id = cm.member_id THEN e.target_platform_author_id
                        ELSE e.source_platform_author_id
                    END
                )
                WHERE e.created_at > NOW() - INTERVAL '30 days'
                GROUP BY cm.campaign_id
            ),
            campaign_scores AS (
                SELECT cm.campaign_id,
                       AVG(a.coordination_score) as avg_coord
                FROM campaign_members cm
                JOIN accounts a ON a.platform_author_id = cm.member_id
                GROUP BY cm.campaign_id
            ),
            campaign_entity_stats AS (
                SELECT c.campaign_id,
                       COUNT(DISTINCT ce.entity_id) as entity_count,
                       COALESCE(
                           jsonb_agg(
                               jsonb_build_object('name', e.name, 'type', e.entity_type, 'mentions', ce.mention_count)
                               ORDER BY ce.mention_count DESC
                           ) FILTER (WHERE e.name IS NOT NULL),
                           '[]'::jsonb
                       ) as top_entities
                FROM campaigns c
                LEFT JOIN campaign_entities ce ON ce.campaign_id = c.campaign_id
                LEFT JOIN entities e ON e.entity_id = ce.entity_id
                WHERE c.status NOT IN ('archived', 'retracted')
                GROUP BY c.campaign_id
            )
            UPDATE campaigns c SET
                internal_edge_density = CASE
                    WHEN ce.node_count > 1 THEN ce.edge_count::float / (ce.node_count * (ce.node_count - 1) / 2)
                    ELSE 0
                END,
                member_edge_count = COALESCE(ce.edge_count, 0),
                avg_coordination_score = COALESCE(cs.avg_coord, 0),
                entity_count = COALESCE(ces.entity_count, 0),
                top_entities = COALESCE(ces.top_entities, '[]'::jsonb)
            FROM campaign_edges ce
            LEFT JOIN campaign_scores cs ON cs.campaign_id = ce.campaign_id
            LEFT JOIN campaign_entity_stats ces ON ces.campaign_id = ce.campaign_id
            WHERE c.campaign_id = ce.campaign_id
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_campaign_metrics", campaigns_updated=count)
        return count


async def compute_entity_campaign_links(pool: asyncpg.Pool) -> int:
    """Link entities to campaigns based on entity mentions in campaign observations.
    Populates campaign_entities junction table."""
    async with pool.acquire() as conn:
        result = await conn.execute("""
            INSERT INTO campaign_entities (campaign_id, entity_id, mention_count)
            SELECT co.campaign_id, em.entity_id, COUNT(*) as mentions
            FROM campaign_observations co
            JOIN entity_mentions em ON em.observation_id = co.observation_id
            GROUP BY co.campaign_id, em.entity_id
            HAVING COUNT(*) >= 2
            ON CONFLICT (campaign_id, entity_id)
            DO UPDATE SET mention_count = EXCLUDED.mention_count
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_entity_campaign_links", links_upserted=count)
        return count


async def compute_posting_entropy_sql(pool: asyncpg.Pool) -> int:
    """Compute posting-hour entropy per account entirely in SQL.
    Shannon entropy: H(X) = -Sigma p(x) log2 p(x)"""
    async with pool.acquire() as conn:
        result = await conn.execute("""
            WITH hour_counts AS (
                SELECT platform_author_id,
                       EXTRACT(HOUR FROM observed_at)::int AS hour,
                       COUNT(*)::float AS cnt
                FROM observations
                WHERE observed_at > NOW() - INTERVAL '7 days'
                  AND deleted_at IS NULL
                GROUP BY platform_author_id, EXTRACT(HOUR FROM observed_at)::int
            ),
            totals AS (
                SELECT platform_author_id, SUM(cnt) AS total
                FROM hour_counts
                GROUP BY platform_author_id
                HAVING SUM(cnt) >= 3
            ),
            entropy AS (
                SELECT hc.platform_author_id,
                       -SUM((hc.cnt / t.total) * LN(hc.cnt / t.total) / LN(2)) AS posting_entropy
                FROM hour_counts hc
                JOIN totals t USING (platform_author_id)
                GROUP BY hc.platform_author_id
            )
            UPDATE accounts a SET posting_entropy = ROUND(e.posting_entropy::numeric, 6)
            FROM entropy e WHERE a.platform_author_id = e.platform_author_id
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_posting_entropy", accounts_updated=count)
        return count


async def compute_hashtag_entropy_sql(pool: asyncpg.Pool) -> int:
    """Compute hashtag diversity entropy per account entirely in SQL."""
    async with pool.acquire() as conn:
        result = await conn.execute("""
            WITH tag_counts AS (
                SELECT o.platform_author_id, h AS tag, COUNT(*)::float AS cnt
                FROM observations o, unnest(o.hashtags) AS h
                WHERE o.observed_at > NOW() - INTERVAL '7 days'
                  AND o.deleted_at IS NULL
                  AND o.hashtags IS NOT NULL
                GROUP BY o.platform_author_id, h
            ),
            totals AS (
                SELECT platform_author_id, SUM(cnt) AS total
                FROM tag_counts
                GROUP BY platform_author_id
                HAVING SUM(cnt) >= 3
            ),
            entropy AS (
                SELECT tc.platform_author_id,
                       -SUM((tc.cnt / t.total) * LN(tc.cnt / t.total) / LN(2)) AS hashtag_entropy
                FROM tag_counts tc
                JOIN totals t USING (platform_author_id)
                GROUP BY tc.platform_author_id
            )
            UPDATE accounts a SET hashtag_entropy = ROUND(e.hashtag_entropy::numeric, 6)
            FROM entropy e WHERE a.platform_author_id = e.platform_author_id
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_hashtag_entropy", accounts_updated=count)
        return count


async def compute_behavioral_drift_sql(pool: asyncpg.Pool) -> int:
    """Detect behavioral drift via KL divergence entirely in SQL.
    Compares first-half vs second-half posting-hour distributions."""
    async with pool.acquire() as conn:
        result = await conn.execute("""
            WITH ranked AS (
                SELECT platform_author_id,
                       EXTRACT(HOUR FROM observed_at)::int AS hour,
                       ROW_NUMBER() OVER (PARTITION BY platform_author_id ORDER BY observed_at) AS rn,
                       COUNT(*) OVER (PARTITION BY platform_author_id) AS total_posts
                FROM observations
                WHERE observed_at > NOW() - INTERVAL '30 days'
                  AND deleted_at IS NULL
            ),
            baseline AS (
                SELECT platform_author_id, hour, COUNT(*)::float AS cnt
                FROM ranked WHERE rn <= total_posts / 2
                GROUP BY platform_author_id, hour
            ),
            current_period AS (
                SELECT platform_author_id, hour, COUNT(*)::float AS cnt
                FROM ranked WHERE rn > total_posts / 2
                GROUP BY platform_author_id, hour
            ),
            baseline_totals AS (
                SELECT platform_author_id, SUM(cnt) AS total FROM baseline GROUP BY platform_author_id HAVING SUM(cnt) >= 5
            ),
            current_totals AS (
                SELECT platform_author_id, SUM(cnt) AS total FROM current_period GROUP BY platform_author_id HAVING SUM(cnt) >= 5
            ),
            kl AS (
                SELECT cp.platform_author_id,
                       SUM(
                           ((cp.cnt / ct.total) + 1e-10) *
                           LN(((cp.cnt / ct.total) + 1e-10) / ((COALESCE(bl.cnt, 0) / bt.total) + 1e-10)) / LN(2)
                       ) AS kl_divergence
                FROM current_period cp
                JOIN current_totals ct USING (platform_author_id)
                JOIN baseline_totals bt USING (platform_author_id)
                LEFT JOIN baseline bl ON bl.platform_author_id = cp.platform_author_id AND bl.hour = cp.hour
                GROUP BY cp.platform_author_id
            )
            UPDATE accounts a SET behavioral_drift = ROUND(GREATEST(k.kl_divergence, 0)::numeric, 6)
            FROM kl k
            WHERE a.platform_author_id = k.platform_author_id
              AND k.kl_divergence > 2.0
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_behavioral_drift", drifted_accounts=count)
        return count


async def compute_clustering_coefficient_sql(pool: asyncpg.Pool) -> int:
    """Compute clustering coefficient via triangle counting in SQL."""
    async with pool.acquire() as conn:
        result = await conn.execute("""
            WITH recent_edges AS (
                SELECT source_platform_author_id AS src, target_platform_author_id AS tgt
                FROM edges WHERE created_at > NOW() - INTERVAL '7 days'
                UNION
                SELECT target_platform_author_id, source_platform_author_id
                FROM edges WHERE created_at > NOW() - INTERVAL '7 days'
            ),
            triangles AS (
                SELECT e1.src AS node, COUNT(*) AS tri_count
                FROM recent_edges e1
                JOIN recent_edges e2 ON e1.tgt = e2.src AND e2.tgt != e1.src
                JOIN recent_edges e3 ON e2.tgt = e3.src AND e3.tgt = e1.src
                GROUP BY e1.src
            ),
            degrees AS (
                SELECT src AS node, COUNT(DISTINCT tgt) AS degree
                FROM recent_edges
                GROUP BY src
            )
            UPDATE accounts a SET clustering_coefficient =
                CASE WHEN d.degree < 2 THEN 0
                     ELSE ROUND((COALESCE(t.tri_count, 0)::float / (d.degree * (d.degree - 1)))::numeric, 6)
                END
            FROM degrees d
            LEFT JOIN triangles t ON t.node = d.node
            WHERE a.platform_author_id = d.node
        """)
        count = int(result.split()[-1]) if result else 0
        log.info("sql_clustering_coefficient", accounts_updated=count)
        return count


# SQL metric columns (degree_centrality, co_timing_degree, co_content_degree,
# behavioral_drift, clustering_coefficient) are owned by the TypeORM migration
# GraphMetricColumnsAndEdgeDedup. The runtime ensure_sql_metric_columns helper
# was removed — schema is migration-owned, not ALTER-added at runtime.
