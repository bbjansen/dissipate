import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CursorPaginatedResponse, CURSOR_MAX_LIMIT } from '@dissipate/common/database/pagination.dto';
import type {
  RadarEventResponse,
  RadarEventStatsResponse,
  RadarTrendDataPoint,
} from './dto/radar-event.dto';

interface RawRadarEvent {
  id: string;
  watchlist_item_id: string | null;
  alert_type: string;
  severity: string;
  title: string;
  body: string;
  detection_data: unknown;
  channel: string;
  delivered_at: Date | string | null;
  created_at: Date | string;
}

@Injectable()
export class RadarEventRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async findRecentForUser(
    userId: string,
    limit = 50,
    cursor?: string,
  ): Promise<CursorPaginatedResponse<RadarEventResponse>> {
    const clampedLimit = Math.min(limit, CURSOR_MAX_LIMIT);

    const params: unknown[] = [userId];
    let cursorClause = '';
    if (cursor) {
      params.push(cursor);
      cursorClause = `AND created_at < $${params.length}`;
    }
    params.push(clampedLimit);
    const limitIdx = params.length;

    const rawRows: RawRadarEvent[] = await this.ds.query(
      `SELECT id, watchlist_item_id, alert_type, severity, title, body,
              detection_data, channel, delivered_at, created_at
       FROM radar_events
       WHERE user_id = $1
         ${cursorClause}
       ORDER BY created_at DESC
       LIMIT $${limitIdx}`,
      params,
    );

    const rows = rawRows.map((row) => this.mapRow(row));
    const hasMore = rows.length === clampedLimit;
    const nextCursor = hasMore && rows.length > 0
      ? rows[rows.length - 1]!.created_at
      : null;

    return new CursorPaginatedResponse(rows, nextCursor, hasMore);
  }

  async getStats(userId: string): Promise<RadarEventStatsResponse> {
    const totalRows: Array<{ total: string }> = await this.ds.query(
      `SELECT COUNT(*) AS total
       FROM radar_events
       WHERE user_id = $1
         AND created_at > NOW() - INTERVAL '24 hours'`,
      [userId],
    );

    const byTypeRows: Array<{ alert_type: string; cnt: string }> = await this.ds.query(
      `SELECT alert_type, COUNT(*) AS cnt
       FROM radar_events
       WHERE user_id = $1
         AND created_at > NOW() - INTERVAL '24 hours'
       GROUP BY alert_type`,
      [userId],
    );

    const byItemRows: Array<{ watchlist_item_id: string; cnt: string }> = await this.ds.query(
      `SELECT watchlist_item_id, COUNT(*) AS cnt
       FROM radar_events
       WHERE user_id = $1
         AND created_at > NOW() - INTERVAL '24 hours'
         AND watchlist_item_id IS NOT NULL
       GROUP BY watchlist_item_id`,
      [userId],
    );

    const by_type: Record<string, number> = {};
    for (const row of byTypeRows) {
      by_type[row.alert_type] = parseInt(row.cnt, 10);
    }

    const by_watchlist_item: Record<string, number> = {};
    for (const row of byItemRows) {
      by_watchlist_item[row.watchlist_item_id] = parseInt(row.cnt, 10);
    }

    return {
      total: parseInt(String(totalRows[0]?.total ?? '0'), 10),
      by_type,
      by_watchlist_item,
    };
  }

  async getTrends(
    userId: string,
    itemId: string,
    hours = 24,
  ): Promise<RadarTrendDataPoint[]> {
    const itemRows: Array<{ item_type: string; item_value: string }> = await this.ds.query(
      `SELECT item_type, item_value
       FROM radar_watchlists
       WHERE id = $1 AND user_id = $2`,
      [itemId, userId],
    );

    const item = itemRows[0];
    if (!item) return [];

    const searchValue = item.item_value.replace('#', '');

    const rows: Array<{ ts: Date | string; volume: string; sentiment: string | null }> =
      await this.ds.query(
        `SELECT
          DATE_TRUNC('hour', observed_at) AS ts,
          COUNT(*) AS volume,
          AVG((cognitive_enrichment->>'sentiment')::float)
            FILTER (WHERE cognitive_enrichment->>'sentiment' IS NOT NULL) AS sentiment
        FROM observations
        WHERE observed_at > NOW() - make_interval(hours => $1)
          AND (
            (hashtags @> ARRAY[$2]::text[])
            OR (text_content ILIKE '%' || $2 || '%')
          )
          AND deleted_at IS NULL
        GROUP BY DATE_TRUNC('hour', observed_at)
        ORDER BY ts`,
        [hours, searchValue],
      );

    return rows.map((r) => ({
      timestamp: new Date(r.ts).toISOString(),
      volume: parseInt(r.volume, 10),
      sentiment: r.sentiment != null ? parseFloat(r.sentiment) : null,
    }));
  }

  private mapRow(row: RawRadarEvent): RadarEventResponse {
    return {
      id: row.id,
      watchlist_item_id: row.watchlist_item_id,
      alert_type: row.alert_type,
      severity: row.severity,
      title: row.title,
      body: row.body,
      detection_data: (row.detection_data ?? {}) as Record<string, unknown>,
      channel: row.channel,
      delivered_at: row.delivered_at ? new Date(row.delivered_at).toISOString() : null,
      created_at: new Date(row.created_at).toISOString(),
    };
  }
}
