import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/**
 * Read-only aggregation queries backing the report generators. Kept separate
 * from ReportsRepository (schedule/generated CRUD) so each repository stays
 * focused: this one only runs the analytical SELECTs the generators consume.
 *
 * All queries are parameterised ($1, $2, …) and clamp their own limits.
 * Time windows are expressed as a look-back interval in days ($1).
 */

/** Top ranked label with a count (e.g. narrative domain × occurrences). */
export interface LabelCount {
  label: string;
  count: number;
}

/** A flagged account ranked by risk scores. */
export interface FlaggedAccount {
  platform_author_id: string;
  platform: string;
  coordination_score: number | null;
  automation_score: number | null;
  trust_score_current: number | null;
  observation_count: number;
}

/** A recent campaign summary row. */
export interface CampaignRow {
  campaign_id: string;
  name: string | null;
  status: string;
  coordination_score: number;
  account_count: number;
  observation_count: number;
  last_activity_at: string;
}

/** Top entity by mention count. */
export interface EntityRow {
  entity_id: string;
  entity_type: string;
  name: string;
  mention_count: number;
}

/** An entity co-occurrence edge (two entities sharing observations). */
export interface EntityCoOccurrence {
  source_name: string;
  source_type: string;
  target_name: string;
  target_type: string;
  weight: number;
}

/** An account-coordination network edge. */
export interface NetworkEdge {
  source_platform_author_id: string;
  target_platform_author_id: string;
  edge_type: string;
  weight: number;
  campaign_id: string | null;
}

/** An audit-log grouping (actor/role/action/resource × count). */
export interface AuditGroup {
  label: string;
  count: number;
}

const MAX_LIMIT = 100;

function clamp(limit: number | undefined, fallback: number): number {
  const n = limit ?? fallback;
  return Math.max(1, Math.min(n, MAX_LIMIT));
}

/** `threat_level` is free text; these are the CIB "actionable" tiers. */
const HIGH_THREAT_LEVELS = ['explicit', 'actionable'];

@Injectable()
export class ReportAggregationsRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  // ── threat-intel-brief ────────────────────────────────────────────────

  topNarrativeDomains(days: number, limit?: number): Promise<LabelCount[]> {
    return this.ds.query(
      `SELECT narrative_domain AS label, count(*)::int AS count
       FROM observations
       WHERE deleted_at IS NULL
         AND narrative_domain IS NOT NULL
         AND observed_at >= now() - ($1 || ' days')::interval
       GROUP BY narrative_domain
       ORDER BY count DESC
       LIMIT $2`,
      [days, clamp(limit, 10)]
    );
  }

  topManipulationTactics(days: number, limit?: number): Promise<LabelCount[]> {
    // manipulation_tactics is a text[]; unnest to count individual tactics.
    return this.ds.query(
      `SELECT tactic AS label, count(*)::int AS count
       FROM observations o,
            LATERAL unnest(o.manipulation_tactics) AS tactic
       WHERE o.deleted_at IS NULL
         AND o.manipulation_tactics IS NOT NULL
         AND o.observed_at >= now() - ($1 || ' days')::interval
       GROUP BY tactic
       ORDER BY count DESC
       LIMIT $2`,
      [days, clamp(limit, 10)]
    );
  }

  async countHighThreatObservations(days: number): Promise<number> {
    const rows: Array<{ count: number }> = await this.ds.query(
      `SELECT count(*)::int AS count
       FROM observations
       WHERE deleted_at IS NULL
         AND threat_level = ANY($2)
         AND observed_at >= now() - ($1 || ' days')::interval`,
      [days, HIGH_THREAT_LEVELS]
    );
    return rows[0]?.count ?? 0;
  }

  topFlaggedAccounts(limit?: number): Promise<FlaggedAccount[]> {
    return this.ds.query(
      `SELECT
         platform_author_id,
         platform::text AS platform,
         coordination_score,
         automation_score,
         trust_score_current::float8 AS trust_score_current,
         observation_count
       FROM accounts
       WHERE deleted_at IS NULL
         AND coordination_score IS NOT NULL
       ORDER BY coordination_score DESC NULLS LAST
       LIMIT $1`,
      [clamp(limit, 10)]
    );
  }

  recentCampaigns(days: number, limit?: number): Promise<CampaignRow[]> {
    return this.ds.query(
      `SELECT
         campaign_id,
         name,
         status::text AS status,
         coordination_score,
         account_count,
         observation_count,
         last_activity_at
       FROM campaigns
       WHERE status NOT IN ('retracted', 'archived')
         AND last_activity_at >= now() - ($1 || ' days')::interval
       ORDER BY last_activity_at DESC
       LIMIT $2`,
      [days, clamp(limit, 10)]
    );
  }

  // ── entity-network ────────────────────────────────────────────────────

  topEntities(limit?: number): Promise<EntityRow[]> {
    return this.ds.query(
      `SELECT entity_id, entity_type, name, mention_count
       FROM entities
       WHERE mention_count > 0
       ORDER BY mention_count DESC
       LIMIT $1`,
      [clamp(limit, 20)]
    );
  }

  entityCoOccurrences(limit?: number): Promise<EntityCoOccurrence[]> {
    // Co-occurrence = two distinct entities mentioned in the same observation.
    // em1.entity_id < em2.entity_id de-duplicates the symmetric pair.
    return this.ds.query(
      `SELECT
         se.name AS source_name,
         se.entity_type AS source_type,
         te.name AS target_name,
         te.entity_type AS target_type,
         count(*)::int AS weight
       FROM entity_mentions em1
       JOIN entity_mentions em2
         ON em1.observation_id = em2.observation_id
        AND em1.entity_id < em2.entity_id
       JOIN entities se ON se.entity_id = em1.entity_id
       JOIN entities te ON te.entity_id = em2.entity_id
       GROUP BY se.name, se.entity_type, te.name, te.entity_type
       ORDER BY weight DESC
       LIMIT $1`,
      [clamp(limit, 25)]
    );
  }

  // ── demographic-analysis ──────────────────────────────────────────────

  demographicBreakdown(column: string, days: number, limit?: number): Promise<LabelCount[]> {
    // `column` is a fixed allow-listed identifier (never user input); see
    // DemographicAnalysisGenerator. Interpolated because Postgres cannot
    // parameterise identifiers.
    return this.ds.query(
      `SELECT ${column} AS label, count(*)::int AS count
       FROM observations
       WHERE deleted_at IS NULL
         AND ${column} IS NOT NULL
         AND observed_at >= now() - ($1 || ' days')::interval
       GROUP BY ${column}
       ORDER BY count DESC
       LIMIT $2`,
      [days, clamp(limit, 15)]
    );
  }

  culturalIdentityBreakdown(days: number, limit?: number): Promise<LabelCount[]> {
    // cultural_identity_signals is a text[]; unnest to count each signal.
    return this.ds.query(
      `SELECT signal AS label, count(*)::int AS count
       FROM observations o,
            LATERAL unnest(o.cultural_identity_signals) AS signal
       WHERE o.deleted_at IS NULL
         AND o.cultural_identity_signals IS NOT NULL
         AND o.observed_at >= now() - ($1 || ' days')::interval
       GROUP BY signal
       ORDER BY count DESC
       LIMIT $2`,
      [days, clamp(limit, 15)]
    );
  }

  // ── network-analysis ──────────────────────────────────────────────────

  async networkStats(days: number): Promise<{
    edge_count: number;
    node_count: number;
    avg_weight: number;
    clustered_accounts: number;
  }> {
    const rows: Array<{
      edge_count: number;
      node_count: number;
      avg_weight: number;
      clustered_accounts: number;
    }> = await this.ds.query(
      `SELECT
         (SELECT count(*)::int FROM edges
          WHERE created_at >= now() - ($1 || ' days')::interval) AS edge_count,
         (SELECT count(DISTINCT author)::int FROM (
            SELECT source_platform_author_id AS author FROM edges
             WHERE created_at >= now() - ($1 || ' days')::interval
            UNION
            SELECT target_platform_author_id AS author FROM edges
             WHERE created_at >= now() - ($1 || ' days')::interval
          ) AS authors) AS node_count,
         COALESCE((SELECT round(avg(weight)::numeric, 4)::float8 FROM edges
          WHERE created_at >= now() - ($1 || ' days')::interval), 0) AS avg_weight,
         (SELECT count(*)::int FROM accounts
          WHERE deleted_at IS NULL AND identity_cluster_id IS NOT NULL) AS clustered_accounts`,
      [days]
    );
    return rows[0] ?? { edge_count: 0, node_count: 0, avg_weight: 0, clustered_accounts: 0 };
  }

  highCoordinationAccounts(days: number, limit?: number): Promise<FlaggedAccount[]> {
    return this.ds.query(
      `SELECT
         platform_author_id,
         platform::text AS platform,
         coordination_score,
         automation_score,
         trust_score_current::float8 AS trust_score_current,
         observation_count
       FROM accounts
       WHERE deleted_at IS NULL
         AND coordination_score IS NOT NULL
         AND (last_active_at IS NULL
              OR last_active_at >= now() - ($1 || ' days')::interval)
       ORDER BY coordination_score DESC NULLS LAST
       LIMIT $2`,
      [days, clamp(limit, 20)]
    );
  }

  topNetworkEdges(days: number, limit?: number): Promise<NetworkEdge[]> {
    return this.ds.query(
      `SELECT
         source_platform_author_id,
         target_platform_author_id,
         edge_type::text AS edge_type,
         weight::float8 AS weight,
         campaign_id
       FROM edges
       WHERE created_at >= now() - ($1 || ' days')::interval
       ORDER BY weight DESC
       LIMIT $2`,
      [days, clamp(limit, 25)]
    );
  }

  // ── compliance-audit ──────────────────────────────────────────────────

  auditGroupBy(column: string, days: number, limit?: number): Promise<AuditGroup[]> {
    // `column` is a fixed allow-listed identifier (never user input); see
    // ComplianceAuditGenerator.
    return this.ds.query(
      `SELECT COALESCE(${column}, '(none)') AS label, count(*)::int AS count
       FROM audit_log
       WHERE created_at >= now() - ($1 || ' days')::interval
       GROUP BY ${column}
       ORDER BY count DESC
       LIMIT $2`,
      [days, clamp(limit, 25)]
    );
  }

  async auditTotal(days: number): Promise<number> {
    const rows: Array<{ count: number }> = await this.ds.query(
      `SELECT count(*)::int AS count
       FROM audit_log
       WHERE created_at >= now() - ($1 || ' days')::interval`,
      [days]
    );
    return rows[0]?.count ?? 0;
  }
}
