import { Injectable } from '@nestjs/common';
import { eq, and, desc, count } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { userSubscriptions } from '../../../../../../infrastructure/database/schema/user-subscriptions.schema';
import { pushNotificationLog } from '../../../../../../infrastructure/database/schema/push-notification-log.schema';
import { SubscribeDto } from './dto/subscribe.dto';
import { UpdatePreferencesDto } from './dto/preferences.dto';

@Injectable()
export class NotificationsRepository extends BaseRepository {
  protected readonly cachePrefix = 'notifications';

  async subscribe(userId: string, dto: SubscribeDto) {
    const [entry] = await this.db
      .insert(userSubscriptions)
      .values({
        user_id: userId,
        endpoint: dto.endpoint,
        p256dh: dto.p256dh,
        auth: dto.auth,
        channel: dto.channel ?? 'web_push',
      })
      .returning();

    return entry!;
  }

  async unsubscribe(userId: string, endpoint: string) {
    const [deleted] = await this.db
      .delete(userSubscriptions)
      .where(
        and(
          eq(userSubscriptions.user_id, userId),
          eq(userSubscriptions.endpoint, endpoint),
        ),
      )
      .returning();

    return deleted ?? null;
  }

  async getPreferences(userId: string) {
    const rows = await this.db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.user_id, userId));

    return rows;
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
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

    const rows = await this.db
      .update(userSubscriptions)
      .set(updates)
      .where(eq(userSubscriptions.user_id, userId))
      .returning();

    return rows;
  }

  async getHistory(userId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;

    const where = eq(pushNotificationLog.user_id, userId);

    const [items, totalResult] = await Promise.all([
      this.db
        .select()
        .from(pushNotificationLog)
        .where(where)
        .orderBy(desc(pushNotificationLog.created_at))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(pushNotificationLog)
        .where(where),
    ]);

    const total = totalResult[0]?.count ?? 0;

    return this.buildPaginatedResponse(items, total, { page, limit, skip: offset });
  }
}
