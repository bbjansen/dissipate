import { Injectable, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';

export interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

const CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class CampaignTimelineRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign-timeline';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async getTimeline(campaignId: string): Promise<TimelinePoint[]> {
    return this.cached<TimelinePoint[]>(`id:${campaignId}`, CACHE_TTL_MS, async () => {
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
    });
  }
}
