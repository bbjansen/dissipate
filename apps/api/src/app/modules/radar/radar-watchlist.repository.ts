import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RadarWatchlist } from '@dissipate/infrastructure/database/entities/radar-watchlist.entity';
import type { WatchlistItemResponse } from './dto/watchlist-item.dto';

@Injectable()
export class RadarWatchlistRepository {
  constructor(
    @InjectRepository(RadarWatchlist) private readonly repo: Repository<RadarWatchlist>
  ) {}

  async findAllForUser(userId: string): Promise<WatchlistItemResponse[]> {
    const rows = await this.repo.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
    return rows.map((row) => this.mapRow(row));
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
    }
  ): Promise<WatchlistItemResponse> {
    const entity = this.repo.create({
      user_id: userId,
      item_type: dto.item_type,
      item_value: dto.item_value,
      label: dto.label ?? null,
      track_sentiment: dto.track_sentiment ?? false,
      volume_threshold: dto.volume_threshold ?? 3.0,
      min_severity: dto.min_severity ?? 'medium',
    } as unknown as Partial<RadarWatchlist>);
    const saved = await this.repo.save(entity);
    return this.mapRow(saved);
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
    }
  ): Promise<WatchlistItemResponse | null> {
    const updates: Partial<RadarWatchlist> = {};
    if (dto.label !== undefined) updates.label = dto.label;
    if (dto.enabled !== undefined) (updates as Record<string, unknown>)['enabled'] = dto.enabled;
    if (dto.track_sentiment !== undefined)
      (updates as Record<string, unknown>)['track_sentiment'] = dto.track_sentiment;
    if (dto.volume_threshold !== undefined)
      (updates as Record<string, unknown>)['volume_threshold'] = dto.volume_threshold;
    if (dto.min_severity !== undefined)
      (updates as Record<string, unknown>)['min_severity'] = dto.min_severity;

    if (Object.keys(updates).length === 0) return this.findById(userId, itemId);

    (updates as Record<string, unknown>)['updated_at'] = new Date();

    const result = await this.repo.update({ id: itemId, user_id: userId }, updates);
    if (!result.affected) return null;

    return this.findById(userId, itemId);
  }

  async delete(userId: string, itemId: string): Promise<boolean> {
    const result = await this.repo.delete({ id: itemId, user_id: userId });
    return (result.affected ?? 0) > 0;
  }

  private async findById(userId: string, itemId: string): Promise<WatchlistItemResponse | null> {
    const row = await this.repo.findOne({ where: { id: itemId, user_id: userId } });
    return row ? this.mapRow(row) : null;
  }

  private mapRow(row: RadarWatchlist): WatchlistItemResponse {
    const r = row as unknown as Record<string, unknown>;
    return {
      id: r['id'] as string,
      item_type: r['item_type'] as string,
      item_value: r['item_value'] as string,
      label: r['label'] as string | null,
      enabled: r['enabled'] as boolean,
      min_severity: r['min_severity'] as string,
      track_sentiment: r['track_sentiment'] as boolean,
      volume_threshold: Number(r['volume_threshold']),
      created_at: new Date(r['created_at'] as string | Date).toISOString(),
      updated_at: new Date(r['updated_at'] as string | Date).toISOString(),
    };
  }
}
