import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { CursorPaginatedResponse, CURSOR_MAX_LIMIT } from '../../../../../../libs/common/database/pagination.dto';
import type {
  RadarEventResponse,
  RadarEventStatsResponse,
  RadarTrendDataPoint,
} from './dto/radar-event.dto';

@Injectable()
export class RadarEventRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async findRecentForUser(
    userId: string,
    limit: number = 50,
    cursor?: string,
  ): Promise<CursorPaginatedResponse<RadarEventResponse>> {
    const clampedLimit = Math.min(limit, CURSOR_MAX_LIMIT);

    const cursorClause = cursor
      ? sql`AND created_at < ${cursor}`
      : sql``;

    const result = await this.db.execute(sql`
      SELECT id, watchlist_item_id, alert_type, severity, title, body,
             detection_data, channel, delivered_at, created_at
      FROM radar_events
      WHERE user_id = ${userId}
        ${cursorClause}
      ORDER BY created_at DESC
      LIMIT ${clampedLimit}
    `);

    const rows = (result.rows ?? []).map((row: any) => this.mapRow(row));
    const hasMore = rows.length === clampedLimit;
    const nextCursor = hasMore && rows.length > 0
      ? rows[rows.length - 1]!.created_at
      : null;

    return new CursorPaginatedResponse(rows, nextCursor, hasMore);
  }

  async getStats(userId: string): Promise<RadarEventStatsResponse> {
    const totalResult = await this.db.execute(sql`
      SELECT COUNT(*) AS total
      FROM radar_events
      WHERE user_id = ${userId}
        AND created_at > NOW() - INTERVAL '24 hours'
    `);

    const byTypeResult = await this.db.execute(sql`
      SELECT alert_type, COUNT(*) AS cnt
      FROM radar_events
      WHERE user_id = ${userId}
        AND created_at > NOW() - INTERVAL '24 hours'
      GROUP BY alert_type
    `);

    const byItemResult = await this.db.execute(sql`
      SELECT watchlist_item_id, COUNT(*) AS cnt
      FROM radar_events
      WHERE user_id = ${userId}
        AND created_at > NOW() - INTERVAL '24 hours'
        AND watchlist_item_id IS NOT NULL
      GROUP BY watchlist_item_id
    `);

    const by_type: Record<string, number> = {};
    for (const row of (byTypeResult.rows ?? []) as any[]) {
      by_type[row.alert_type] = parseInt(row.cnt, 10);
    }

    const by_watchlist_item: Record<string, number> = {};
    for (const row of (byItemResult.rows ?? []) as any[]) {
      by_watchlist_item[row.watchlist_item_id] = parseInt(row.cnt, 10);
    }

    return {
      total: parseInt(String((totalResult.rows ?? [])[0]?.total ?? '0'), 10),
      by_type,
      by_watchlist_item,
    };
  }

  async getTrends(
    userId: string,
    itemId: string,
    hours: number = 24,
  ): Promise<RadarTrendDataPoint[]> {
    const itemResult = await this.db.execute(sql`
      SELECT item_type, item_value
      FROM radar_watchlists
      WHERE id = ${itemId} AND user_id = ${userId}
    `);

    const item = (itemResult.rows ?? [])[0] as any;
    if (!item) return [];

    const searchValue = (item.item_value as string).replace('#', '');

    const result = await this.db.execute(sql`
      SELECT
        DATE_TRUNC('hour', observed_at) AS ts,
        COUNT(*) AS volume,
        AVG((cognitive_enrichment->>'sentiment')::float)
          FILTER (WHERE cognitive_enrichment->>'sentiment' IS NOT NULL) AS sentiment
      FROM observations
      WHERE observed_at > NOW() - make_interval(hours => ${hours})
        AND (
          (hashtags @> ARRAY[${searchValue}]::text[])
          OR (text_content ILIKE '%' || ${searchValue} || '%')
        )
        AND deleted_at IS NULL
      GROUP BY DATE_TRUNC('hour', observed_at)
      ORDER BY ts
    `);

    return (result.rows ?? []).map((r: any) => ({
      timestamp: new Date(r.ts).toISOString(),
      volume: parseInt(r.volume, 10),
      sentiment: r.sentiment != null ? parseFloat(r.sentiment) : null,
    }));
  }

  private mapRow(row: any): RadarEventResponse {
    return {
      id: row.id,
      watchlist_item_id: row.watchlist_item_id,
      alert_type: row.alert_type,
      severity: row.severity,
      title: row.title,
      body: row.body,
      detection_data: row.detection_data,
      channel: row.channel,
      delivered_at: row.delivered_at ? new Date(row.delivered_at).toISOString() : null,
      created_at: new Date(row.created_at).toISOString(),
    };
  }
}
