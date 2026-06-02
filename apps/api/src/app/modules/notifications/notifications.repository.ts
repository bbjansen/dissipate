import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { UserSubscription } from '@dissipate/infrastructure/database/entities/user-subscription.entity';
import { PushNotificationLog } from '@dissipate/infrastructure/database/entities/push-notification-log.entity';
import { SubscribeDto } from './dto/subscribe.dto';
import { UpdatePreferencesDto } from './dto/preferences.dto';

@Injectable()
export class NotificationsRepository extends BaseRepository {
  protected readonly cachePrefix = 'notifications';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async subscribe(userId: string, dto: SubscribeDto) {
    const repo = this.ds.getRepository(UserSubscription);
    const entity = repo.create({
      user_id: userId,
      endpoint: dto.endpoint,
      p256dh: dto.p256dh,
      auth: dto.auth,
      channel: dto.channel ?? 'web_push',
    });
    return repo.save(entity);
  }

  async unsubscribe(userId: string, endpoint: string) {
    const repo = this.ds.getRepository(UserSubscription);
    const target = await repo.findOne({ where: { user_id: userId, endpoint } });
    if (!target) return null;
    await repo.delete({ user_id: userId, endpoint });
    return target;
  }

  async getPreferences(userId: string) {
    const repo = this.ds.getRepository(UserSubscription);
    return repo.find({ where: { user_id: userId } });
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const repo = this.ds.getRepository(UserSubscription);
    const updates: Record<string, unknown> = {};

    if (dto.categories !== undefined) {
      updates['categories'] = dto.categories;
    }
    if (dto.severity_floor !== undefined) {
      updates['severity_floor'] = dto.severity_floor;
    }
    if (dto.digest_enabled !== undefined) {
      updates['digest_enabled'] = dto.digest_enabled;
    }
    if (dto.digest_interval !== undefined) {
      updates['digest_interval'] = dto.digest_interval;
    }

    if (Object.keys(updates).length === 0) {
      return this.getPreferences(userId);
    }

    await repo.update({ user_id: userId }, updates as QueryDeepPartialEntity<UserSubscription>);
    return repo.find({ where: { user_id: userId } });
  }

  async getHistory(userId: string, page: number, limit: number) {
    const repo = this.ds.getRepository(PushNotificationLog);
    const offset = (page - 1) * limit;

    const [items, total] = await repo.findAndCount({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
      take: limit,
      skip: offset,
    });

    return this.buildPaginatedResponse(items, total, { page, limit, skip: offset });
  }
}
