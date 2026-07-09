import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';

export type ThreatBand = 'critical' | 'high' | 'moderate' | 'low';

export interface ThreatReason {
  /** Machine key so the UI can pick an icon/colour. */
  code: 'automation' | 'coordination' | 'llm_threat' | 'campaign' | 'clique' | 'stale';
  /** Human-readable explanation. */
  label: string;
  /** 0-1 contribution this signal made to the score (before decay). */
  weight: number;
}

export interface AccountThreat {
  platform_author_id: string;
  /** 0-1 combined, decayed threat score. */
  threat_score: number;
  band: ThreatBand;
  /** The axes that fed the score, each 0-1. */
  components: {
    automation: number;
    coordination: number;
    llm_threat: number;
    campaign: number;
  };
  /** Freshness multiplier (1 = fresh, →0 as the account goes stale). */
  freshness: number;
  /** Structured "why is this flagged" — sorted by contribution desc. */
  reasons: ThreatReason[];
  scored: boolean;
}

const CACHE_TTL_MS = 30_000;

// Axis weights (sum = 1.0 before decay). Automation and coordination are the
// two behavioural axes; the LLM threat rollup and campaign membership add
// context the graph/ML models don't see.
const W_AUTOMATION = 0.3;
const W_COORDINATION = 0.3;
const W_LLM = 0.25;
const W_CAMPAIGN = 0.15;

// A high-threat observation count of this many saturates the LLM axis.
const LLM_SATURATION = 3;
// Freshness half-life: the decayed score halves every N days since last seen.
const FRESHNESS_HALFLIFE_DAYS = 14;

const BAND_THRESHOLDS: Array<[number, ThreatBand]> = [
  [0.75, 'critical'],
  [0.5, 'high'],
  [0.25, 'moderate'],
  [0, 'low'],
];

interface ThreatRow {
  automation_score: number | null;
  coordination_score: number | null;
  clique_score: number | null;
  freshness_score: number | null;
  days_since_seen: number | null;
  high_threat_obs: number;
  mid_threat_obs: number;
  campaign_count: number;
}

/**
 * Derives ONE defensible, explainable account threat score from the signals the
 * pipeline already computes — the ML axes (automation/coordination), the LLM
 * per-observation threat rollup, dense-clique membership, and detected-campaign
 * membership — with a freshness decay so a burst-then-dormant account doesn't
 * stay hot forever. Replaces the ad-hoc `max(automation, coordination)`
 * heuristics scattered across the dashboard, and carries `reasons[]` so an
 * analyst can see WHY an account is flagged.
 */
@Injectable()
export class AccountThreatReadModel extends BaseRepository {
  protected readonly cachePrefix = 'account-threat';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService
  ) {
    super(cache);
  }

  async getThreat(platformAuthorId: string): Promise<AccountThreat | null> {
    return this.cached<AccountThreat | null>(
      `threat:${platformAuthorId}`,
      CACHE_TTL_MS,
      async () => {
        const [row]: ThreatRow[] = await this.ds.query(
          `SELECT
             a.automation_score,
             a.coordination_score,
             a.clique_score,
             a.freshness_score,
             EXTRACT(EPOCH FROM (now() - a.last_seen_at)) / 86400.0 AS days_since_seen,
             COALESCE(t.high_threat_obs, 0)::int AS high_threat_obs,
             COALESCE(t.mid_threat_obs, 0)::int  AS mid_threat_obs,
             COALESCE(c.campaign_count, 0)::int   AS campaign_count
           FROM accounts a
           LEFT JOIN LATERAL (
             SELECT
               count(*) FILTER (WHERE o.threat_level IN ('explicit', 'actionable')) AS high_threat_obs,
               count(*) FILTER (WHERE o.threat_level IN ('veiled', 'implicit'))      AS mid_threat_obs
             FROM observations o
             WHERE o.platform_author_id = a.platform_author_id
               AND o.deleted_at IS NULL
           ) t ON TRUE
           LEFT JOIN LATERAL (
             SELECT count(DISTINCT co.campaign_id) AS campaign_count
             FROM observations o2
             JOIN campaign_observations co ON co.observation_id = o2.observation_id
             JOIN campaigns cam ON cam.campaign_id = co.campaign_id
               AND cam.status NOT IN ('retracted', 'archived')
             WHERE o2.platform_author_id = a.platform_author_id
           ) c ON TRUE
           WHERE a.platform_author_id = $1`,
          [platformAuthorId]
        );

        if (!row) return null;
        return AccountThreatReadModel.derive(platformAuthorId, row);
      }
    );
  }

  /** Pure derivation — kept static + exported-shape so it is unit-testable. */
  static derive(platformAuthorId: string, row: ThreatRow): AccountThreat {
    const automation = clamp01(row.automation_score ?? 0);
    const coordination = clamp01(row.coordination_score ?? 0);
    const clique = clamp01(row.clique_score ?? 0);
    // LLM axis saturates at LLM_SATURATION explicit/actionable posts; veiled
    // posts count half.
    const llmThreat = clamp01((row.high_threat_obs + 0.5 * row.mid_threat_obs) / LLM_SATURATION);
    const campaign = row.campaign_count > 0 ? Math.min(1, 0.6 + 0.2 * row.campaign_count) : 0;

    const rawScore =
      W_AUTOMATION * automation +
      W_COORDINATION * coordination +
      W_LLM * llmThreat +
      W_CAMPAIGN * campaign;

    // Freshness: prefer the stored freshness_score; else exponential decay on
    // days since last seen. A never-seen account gets no decay penalty (1).
    const freshness =
      row.freshness_score != null
        ? clamp01(row.freshness_score)
        : row.days_since_seen != null
          ? Math.pow(0.5, Math.max(0, row.days_since_seen) / FRESHNESS_HALFLIFE_DAYS)
          : 1;

    const threatScore = clamp01(rawScore * freshness);

    const reasons: ThreatReason[] = [];
    if (automation >= 0.6)
      reasons.push({
        code: 'automation',
        label: `High automation likelihood (${automation.toFixed(2)})`,
        weight: W_AUTOMATION * automation,
      });
    if (coordination >= 0.5)
      reasons.push({
        code: 'coordination',
        label: `Coordinated behaviour (${coordination.toFixed(2)})`,
        weight: W_COORDINATION * coordination,
      });
    if (row.high_threat_obs > 0)
      reasons.push({
        code: 'llm_threat',
        label: `${row.high_threat_obs} explicit/actionable-threat post${row.high_threat_obs === 1 ? '' : 's'}`,
        weight: W_LLM * llmThreat,
      });
    if (row.campaign_count > 0)
      reasons.push({
        code: 'campaign',
        label: `Member of ${row.campaign_count} detected campaign${row.campaign_count === 1 ? '' : 's'}`,
        weight: W_CAMPAIGN * campaign,
      });
    if (clique >= 0.5)
      reasons.push({
        code: 'clique',
        label: `Dense coordination-cluster member (${clique.toFixed(2)})`,
        weight: 0,
      });
    if (freshness < 0.5)
      reasons.push({
        code: 'stale',
        label: `Score decayed — last active ${Math.round(row.days_since_seen ?? 0)}d ago`,
        weight: 0,
      });
    reasons.sort((a, b) => b.weight - a.weight);

    return {
      platform_author_id: platformAuthorId,
      threat_score: round4(threatScore),
      band: bandFor(threatScore),
      components: {
        automation: round4(automation),
        coordination: round4(coordination),
        llm_threat: round4(llmThreat),
        campaign: round4(campaign),
      },
      freshness: round4(freshness),
      reasons,
      scored: row.automation_score != null || row.coordination_score != null,
    };
  }
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function bandFor(score: number): ThreatBand {
  for (const [threshold, band] of BAND_THRESHOLDS) {
    if (score >= threshold) return band;
  }
  return 'low';
}
