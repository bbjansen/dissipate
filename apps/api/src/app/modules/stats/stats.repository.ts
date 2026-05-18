import { Injectable, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../libs/common/cache/cache.service';

const OVERVIEW_CACHE_TTL_MS = 30_000; // 30 seconds
const THROUGHPUT_CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class StatsRepository extends BaseRepository {
  protected readonly cachePrefix = 'stats';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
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
      const result = await this.db.execute(sql`
        SELECT
          (SELECT count(*)::int FROM observations)       AS observations,
          (SELECT count(*)::int FROM accounts)            AS accounts,
          (SELECT count(*)::int FROM edges)               AS edges,
          (SELECT count(*)::int FROM collectors
           WHERE active = true)                           AS active_collectors,
          (SELECT count(*)::int FROM alerts
           WHERE created_at >= now() - interval '24 hours') AS alerts_24h,
          (SELECT count(*)::int FROM campaigns
           WHERE status NOT IN ('retracted', 'archived'))  AS open_campaigns
      `);
      return result.rows[0] as any;
    });
  }

  async getThroughput(): Promise<any[]> {
    return this.cached('throughput', THROUGHPUT_CACHE_TTL_MS, async () => {
      const rows = await this.db.execute(sql`
        SELECT * FROM mv_throughput_hourly ORDER BY bucket DESC LIMIT 168
      `);
      return rows.rows;
    });
  }

  async getScoreDistribution(): Promise<any[]> {
    return this.cached('score-distribution', THROUGHPUT_CACHE_TTL_MS, async () => {
      const rows = await this.db.execute(sql`
        SELECT * FROM mv_score_distribution ORDER BY bucket ASC
      `);
      return rows.rows;
    });
  }

  async getCollectorHealth(): Promise<Array<{
    trust_tier: string;
    count: number;
    avg_trust_score: number;
  }>> {
    return this.cached('collector-health', OVERVIEW_CACHE_TTL_MS, async () => {
      const result = await this.db.execute(sql`
        SELECT
          trust_tier,
          count(*)::int AS count,
          round(avg(trust_score)::numeric, 3)::real AS avg_trust_score
        FROM collectors
        WHERE active = true AND deleted_at IS NULL
        GROUP BY trust_tier
        ORDER BY trust_tier
      `);
      return result.rows as any;
    });
  }

  async refreshMaterializedViews(): Promise<void> {
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_throughput_hourly`);
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_score_distribution`);
    await this.invalidate('throughput');
    await this.invalidate('score-distribution');
  }
}
