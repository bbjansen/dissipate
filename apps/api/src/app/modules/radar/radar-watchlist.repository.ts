import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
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
    const sets: string[] = [];
    const values: Record<string, unknown> = {};

    if (dto.label !== undefined) { sets.push('label'); values['label'] = dto.label; }
    if (dto.enabled !== undefined) { sets.push('enabled'); values['enabled'] = dto.enabled; }
    if (dto.track_sentiment !== undefined) { sets.push('track_sentiment'); values['track_sentiment'] = dto.track_sentiment; }
    if (dto.volume_threshold !== undefined) { sets.push('volume_threshold'); values['volume_threshold'] = dto.volume_threshold; }
    if (dto.min_severity !== undefined) { sets.push('min_severity'); values['min_severity'] = dto.min_severity; }

    if (sets.length === 0) return this.findById(userId, itemId);

    // Build dynamic SET clause using sql template
    const setClauses = sets.map((field) => {
      const value = values[field];
      switch (field) {
        case 'label': return sql`label = ${value as string}`;
        case 'enabled': return sql`enabled = ${value as boolean}`;
        case 'track_sentiment': return sql`track_sentiment = ${value as boolean}`;
        case 'volume_threshold': return sql`volume_threshold = ${value as number}`;
        case 'min_severity': return sql`min_severity = ${value as string}`;
        default: return sql``;
      }
    });

    // Join SET clauses with commas
    let setFragment = setClauses[0]!;
    for (let i = 1; i < setClauses.length; i++) {
      setFragment = sql`${setFragment}, ${setClauses[i]!}`;
    }
    setFragment = sql`${setFragment}, updated_at = NOW()`;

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
