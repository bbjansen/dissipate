import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';

const OVERVIEW_CACHE_TTL_MS = 15_000; // 15 seconds
const THROUGHPUT_CACHE_TTL_MS = 30_000; // 30 seconds
const ACTIVITY_FEED_CACHE_TTL_MS = 10_000; // 10 seconds

@Injectable()
export class StatsRepository extends BaseRepository {
  protected readonly cachePrefix = 'stats';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService
  ) {
    super(cache);
  }

  async getOverview(): Promise<{
    observations: number;
    accounts: number;
    edges: number;
    active_collectors: number;
    alerts_24h: number;
    open_campaigns: number;
  }> {
    return this.cached('overview', OVERVIEW_CACHE_TTL_MS, async () => {
      const rows = await this.ds.query(`
        SELECT
          (SELECT count(*)::int FROM observations)       AS observations,
          (SELECT count(*)::int FROM accounts)            AS accounts,
          (SELECT count(*)::int FROM edges)               AS edges,
          (SELECT count(*)::int FROM collectors
           WHERE active = true)                           AS active_collectors,
          (SELECT count(*)::int FROM alerts
           WHERE created_at >= now() - interval '24 hours') AS alerts_24h,
          (SELECT count(*)::int FROM campaigns
           WHERE status NOT IN ('retracted', 'archived'))  AS open_campaigns,
          (SELECT count(*)::int FROM entities)              AS entities
      `);
      return rows[0];
    });
  }

  async getThroughput(): Promise<unknown[]> {
    return this.cached('throughput', THROUGHPUT_CACHE_TTL_MS, async () => {
      return this.ds.query(`SELECT * FROM mv_throughput_hourly ORDER BY bucket DESC LIMIT 168`);
    });
  }

  async getScoreDistribution(): Promise<unknown[]> {
    return this.cached('score-distribution', THROUGHPUT_CACHE_TTL_MS, async () => {
      return this.ds.query(`SELECT * FROM mv_score_distribution ORDER BY bucket ASC`);
    });
  }

  async getCollectorHealth(): Promise<
    Array<{
      trust_tier: string;
      count: number;
      avg_trust_score: number;
    }>
  > {
    return this.cached('collector-health', OVERVIEW_CACHE_TTL_MS, async () => {
      return this.ds.query(`
        SELECT
          trust_tier,
          count(*)::int AS count,
          round(avg(trust_score)::numeric, 3)::real AS avg_trust_score
        FROM collectors
        WHERE active = true AND deleted_at IS NULL
        GROUP BY trust_tier
        ORDER BY trust_tier
      `);
    });
  }

  async getActivityFeed(): Promise<unknown[]> {
    return this.cached('activity-feed', ACTIVITY_FEED_CACHE_TTL_MS, async () => {
      return this.ds.query(`
        SELECT observation_id, platform, platform_post_id, platform_author_id,
               observed_at, obs_type, language, cc_who, cc_whom, cc_sentiment,
               likes, reposts, replies, quotes, views,
               stego_flag, stego_score,
               narrative_domain, manipulation_tactics,
               threat_level, threat_actor_type, emotional_valence,
               geographic_signals, subculture_indicators, key_claims,
               llm_provider, llm_enriched_at,
               created_at
        FROM observations
        WHERE deleted_at IS NULL
          AND narrative_domain IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 50
      `);
    });
  }

  // ---------------------------------------------------------------------------
  // LLM FinOps
  // ---------------------------------------------------------------------------

  private static readonly LLM_CACHE_TTL_MS = 30_000;

  private static periodToInterval(period: string): string {
    return period === '24h' ? '24 hours' : period === '7d' ? '7 days' : '30 days';
  }

  async getLlmSummary(period: string): Promise<unknown> {
    const interval = StatsRepository.periodToInterval(period);
    return this.cached(`llm-summary-${period}`, StatsRepository.LLM_CACHE_TTL_MS, async () => {
      const rows = await this.ds.query(`
        SELECT
          COUNT(*)::int                                          AS total_calls,
          COALESCE(SUM(input_tokens), 0)::bigint                AS total_input_tokens,
          COALESCE(SUM(output_tokens), 0)::bigint               AS total_output_tokens,
          COALESCE(SUM(total_tokens), 0)::bigint                AS total_tokens,
          ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 4)    AS real_cost_usd,
          ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 4) AS imputed_cost_usd,
          ROUND(COALESCE(SUM(imputed_cost_usd) - SUM(real_cost_usd), 0)::numeric, 4) AS savings_usd,
          ROUND(AVG(latency_ms))::int                            AS avg_latency_ms,
          COUNT(*) FILTER (WHERE cache_hit)::int                 AS cache_hits,
          COUNT(*) FILTER (WHERE NOT success)::int               AS errors,
          CASE WHEN COUNT(*) > 0
            THEN ROUND(COUNT(*) FILTER (WHERE cache_hit)::numeric / COUNT(*)::numeric * 100, 1)
            ELSE 0 END                                           AS cache_hit_pct
        FROM llm_calls
        WHERE created_at >= NOW() - interval '${interval}'
      `);
      return rows[0];
    });
  }

  async getLlmTimeseries(period: string): Promise<unknown[]> {
    const interval = StatsRepository.periodToInterval(period);
    const bucket = period === '24h' ? 'hour' : 'day';
    return this.cached(`llm-timeseries-${period}`, StatsRepository.LLM_CACHE_TTL_MS, async () => {
      return this.ds.query(`
        SELECT
          date_trunc('${bucket}', created_at) AS bucket,
          COUNT(*)::int                                      AS calls,
          COALESCE(SUM(input_tokens), 0)::bigint             AS input_tokens,
          COALESCE(SUM(output_tokens), 0)::bigint            AS output_tokens,
          ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 6) AS real_cost,
          ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 6) AS imputed_cost,
          COUNT(*) FILTER (WHERE NOT success)::int           AS errors
        FROM llm_calls
        WHERE created_at >= NOW() - interval '${interval}'
        GROUP BY bucket ORDER BY bucket
      `);
    });
  }

  async getLlmByModel(period: string): Promise<unknown[]> {
    const interval = StatsRepository.periodToInterval(period);
    return this.cached(`llm-by-model-${period}`, StatsRepository.LLM_CACHE_TTL_MS, async () => {
      return this.ds.query(`
        SELECT
          provider, model,
          COUNT(*)::int                                          AS calls,
          COALESCE(SUM(input_tokens), 0)::bigint                AS input_tokens,
          COALESCE(SUM(output_tokens), 0)::bigint               AS output_tokens,
          ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 6)    AS real_cost,
          ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 6) AS imputed_cost,
          ROUND(AVG(latency_ms))::int                            AS avg_latency_ms,
          COUNT(*) FILTER (WHERE NOT success)::int               AS errors,
          CASE WHEN COUNT(*) > 0
            THEN ROUND(COUNT(*) FILTER (WHERE NOT success)::numeric / COUNT(*)::numeric * 100, 1)
            ELSE 0 END                                           AS error_rate_pct
        FROM llm_calls
        WHERE created_at >= NOW() - interval '${interval}'
        GROUP BY provider, model ORDER BY calls DESC
      `);
    });
  }

  async getLlmByTier(period: string): Promise<unknown[]> {
    const interval = StatsRepository.periodToInterval(period);
    return this.cached(`llm-by-tier-${period}`, StatsRepository.LLM_CACHE_TTL_MS, async () => {
      return this.ds.query(`
        SELECT
          tier,
          COUNT(*)::int                                          AS calls,
          COALESCE(SUM(total_tokens), 0)::bigint                AS total_tokens,
          ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 6)    AS real_cost,
          ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 6) AS imputed_cost
        FROM llm_calls
        WHERE created_at >= NOW() - interval '${interval}'
        GROUP BY tier ORDER BY calls DESC
      `);
    });
  }

  /**
   * The personalized dashboard aggregates: high-risk account count, the top
   * narrative domains, and the most-suspicious accounts. Global aggregation
   * (matching the existing overview scope) so the home/radar widgets show real
   * data instead of the old hardcoded zeros/empties.
   */
  async getPersonal(): Promise<{
    high_risk_accounts: number;
    top_narratives: { category: string; count: number }[];
    top_suspicious: { pseudonym: string; automation_score: number; coordination_score: number }[];
  }> {
    return this.cached('personal', OVERVIEW_CACHE_TTL_MS, async () => {
      const [highRisk] = await this.ds.query(`
        SELECT count(*)::int AS n FROM accounts
        WHERE automation_score >= 0.6 OR coordination_score >= 0.6
      `);
      const top_narratives = await this.ds.query(`
        SELECT narrative_domain AS category, count(*)::int AS count
        FROM observations
        WHERE narrative_domain IS NOT NULL
          AND narrative_domain NOT IN ('other', 'unclassified')
        GROUP BY narrative_domain
        ORDER BY count DESC
        LIMIT 5
      `);
      const top_suspicious = await this.ds.query(`
        SELECT
          left(platform_author_id, 8) || '…'     AS pseudonym,
          COALESCE(automation_score, 0)::float        AS automation_score,
          COALESCE(coordination_score, 0)::float      AS coordination_score
        FROM accounts
        WHERE automation_score IS NOT NULL OR coordination_score IS NOT NULL
        ORDER BY GREATEST(COALESCE(automation_score, 0), COALESCE(coordination_score, 0)) DESC
        LIMIT 5
      `);
      return { high_risk_accounts: highRisk?.n ?? 0, top_narratives, top_suspicious };
    });
  }

  async refreshMaterializedViews(): Promise<void> {
    await this.ds.query(`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_throughput_hourly`);
    await this.ds.query(`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_score_distribution`);
    await this.ds.query(`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_llm_daily_costs`);
    await this.invalidate('throughput');
    await this.invalidate('score-distribution');
  }
}
