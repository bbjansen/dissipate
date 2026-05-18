import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';

export interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

@Injectable()
export class CampaignTimelineRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getTimeline(campaignId: string): Promise<TimelinePoint[]> {
    const result = await this.db.execute(sql`
      SELECT
        to_char(date_trunc('hour', o.observed_at), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS timestamp,
        count(*)::int AS observation_count,
        coalesce(avg(a.coordination_score), 0)::real AS coordination_score
      FROM campaign_observations co
      JOIN observations o ON o.observation_id = co.observation_id
      LEFT JOIN accounts a ON a.platform_author_id = o.platform_author_id
      WHERE co.campaign_id = ${campaignId}::uuid
      GROUP BY 1
      ORDER BY 1
    `);
    return result.rows as TimelinePoint[];
  }
}
