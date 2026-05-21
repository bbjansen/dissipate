import { Injectable, Inject } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import type { WatchlistItemResponse } from './dto/watchlist-item.dto';

@Injectable()
export class RadarWatchlistRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async findAllForUser(userId: string): Promise<WatchlistItemResponse[]> {
    const result = await this.db.execute(sql`
      SELECT id, item_type, item_value, label, enabled, min_severity,
             track_sentiment, volume_threshold, created_at, updated_at
      FROM radar_watchlists
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
    `);

    return (result.rows ?? []).map((row: any) => this.mapRow(row));
  }

  async create(
    userId: string,
    dto: {
      item_type: string;
      item_value: string;
      label?: string;
      track_sentiment?: boolean;
      volume_threshold?: number;
      min_severity?: string;
    },
  ): Promise<WatchlistItemResponse> {
    const result = await this.db.execute(sql`
      INSERT INTO radar_watchlists (user_id, item_type, item_value, label, track_sentiment, volume_threshold, min_severity)
      VALUES (
        ${userId},
        ${dto.item_type},
        ${dto.item_value},
        ${dto.label ?? null},
        ${dto.track_sentiment ?? false},
        ${dto.volume_threshold ?? 3.0},
        ${dto.min_severity ?? 'medium'}
      )
      RETURNING id, item_type, item_value, label, enabled, min_severity, track_sentiment, volume_threshold, created_at, updated_at
    `);

    return this.mapRow((result.rows ?? [])[0]);
  }

  async update(
    userId: string,
    itemId: string,
    dto: {
      label?: string;
      enabled?: boolean;
      track_sentiment?: boolean;
      volume_threshold?: number;
      min_severity?: string;
    },
  ): Promise<WatchlistItemResponse | null> {
    const updates: SQL[] = [];

    if (dto.label !== undefined) updates.push(sql`label = ${dto.label}`);
    if (dto.enabled !== undefined) updates.push(sql`enabled = ${dto.enabled}`);
    if (dto.track_sentiment !== undefined) updates.push(sql`track_sentiment = ${dto.track_sentiment}`);
    if (dto.volume_threshold !== undefined) updates.push(sql`volume_threshold = ${dto.volume_threshold}`);
    if (dto.min_severity !== undefined) updates.push(sql`min_severity = ${dto.min_severity}`);

    if (updates.length === 0) return this.findById(userId, itemId);

    updates.push(sql`updated_at = NOW()`);
    const setFragment = sql.join(updates, sql`, `);

    const result = await this.db.execute(sql`
      UPDATE radar_watchlists
      SET ${setFragment}
      WHERE id = ${itemId} AND user_id = ${userId}
      RETURNING id, item_type, item_value, label, enabled, min_severity, track_sentiment, volume_threshold, created_at, updated_at
    `);

    const row = (result.rows ?? [])[0];
    return row ? this.mapRow(row) : null;
  }

  async delete(userId: string, itemId: string): Promise<boolean> {
    const result = await this.db.execute(sql`
      DELETE FROM radar_watchlists WHERE id = ${itemId} AND user_id = ${userId}
    `);

    return ((result as any).rowCount ?? 0) > 0;
  }

  private async findById(userId: string, itemId: string): Promise<WatchlistItemResponse | null> {
    const result = await this.db.execute(sql`
      SELECT id, item_type, item_value, label, enabled, min_severity,
             track_sentiment, volume_threshold, created_at, updated_at
      FROM radar_watchlists
      WHERE id = ${itemId} AND user_id = ${userId}
    `);

    const row = (result.rows ?? [])[0];
    return row ? this.mapRow(row) : null;
  }

  private mapRow(row: any): WatchlistItemResponse {
    return {
      id: row.id,
      item_type: row.item_type,
      item_value: row.item_value,
      label: row.label,
      enabled: row.enabled,
      min_severity: row.min_severity,
      track_sentiment: row.track_sentiment,
      volume_threshold: Number(row.volume_threshold),
      created_at: new Date(row.created_at).toISOString(),
      updated_at: new Date(row.updated_at).toISOString(),
    };
  }
}
