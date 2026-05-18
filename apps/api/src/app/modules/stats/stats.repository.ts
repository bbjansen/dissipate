import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Injectable()
export class StatsRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getOverview(): Promise<{
    observations: number;
    accounts: number;
    edges: number;
    active_collectors: number;
    alerts_24h: number;
  }> {
    const result = await this.db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM observations)       AS observations,
        (SELECT count(*)::int FROM accounts)            AS accounts,
        (SELECT count(*)::int FROM edges)               AS edges,
        (SELECT count(*)::int FROM collectors
         WHERE active = true)                           AS active_collectors,
        (SELECT count(*)::int FROM alerts
         WHERE created_at >= now() - interval '24 hours') AS alerts_24h
    `);
    return result.rows[0] as any;
  }

  async getThroughput(): Promise<any[]> {
    const rows = await this.db.execute(sql`
      SELECT * FROM mv_throughput_hourly ORDER BY bucket DESC LIMIT 168
    `);
    return rows.rows;
  }

  async getScoreDistribution(): Promise<any[]> {
    const rows = await this.db.execute(sql`
      SELECT * FROM mv_score_distribution ORDER BY bucket ASC
    `);
    return rows.rows;
  }

  async refreshMaterializedViews(): Promise<void> {
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_throughput_hourly`);
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_score_distribution`);
  }
}
