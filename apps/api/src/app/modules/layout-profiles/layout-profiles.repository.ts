import { Injectable } from '@nestjs/common';
import { eq, and, isNull, or } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { layoutProfiles } from '../../../../../../infrastructure/database/schema/layout-profiles.schema';

type LayoutProfile = typeof layoutProfiles.$inferSelect;
type LayoutProfileInsert = typeof layoutProfiles.$inferInsert;

const CACHE_TTL_MS = 15_000;

@Injectable()
export class LayoutProfileRepository extends BaseRepository {
  protected readonly cachePrefix = 'layout-profile';

  async findByUserAndPage(userId: string, page: string): Promise<LayoutProfile[]> {
    return this.cached<LayoutProfile[]>(`user:${userId}:page:${page}`, CACHE_TTL_MS, async () => {
      return this.db
        .select()
        .from(layoutProfiles)
        .where(and(eq(layoutProfiles.user_id, userId), eq(layoutProfiles.page, page)));
    });
  }

  async findDefaults(page: string): Promise<LayoutProfile[]> {
    return this.cached<LayoutProfile[]>(`defaults:${page}`, CACHE_TTL_MS, async () => {
      return this.db
        .select()
        .from(layoutProfiles)
        .where(
          and(
            eq(layoutProfiles.page, page),
            isNull(layoutProfiles.user_id),
          ),
        );
    });
  }

  async findShared(page: string): Promise<LayoutProfile[]> {
    return this.cached<LayoutProfile[]>(`shared:${page}`, CACHE_TTL_MS, async () => {
      return this.db
        .select()
        .from(layoutProfiles)
        .where(
          and(
            eq(layoutProfiles.page, page),
            eq(layoutProfiles.is_shared, true),
          ),
        );
    });
  }

  async create(data: LayoutProfileInsert): Promise<LayoutProfile> {
    const [row] = await this.db
      .insert(layoutProfiles)
      .values(data)
      .returning();

    await this.invalidateForPage(data.user_id ?? null, data.page);
    return row!;
  }

  async update(id: string, data: Partial<Omit<LayoutProfileInsert, 'id'>>, userId?: string): Promise<LayoutProfile> {
    const condition = userId
      ? and(eq(layoutProfiles.id, id), eq(layoutProfiles.user_id, userId))
      : eq(layoutProfiles.id, id);

    const [row] = await this.db
      .update(layoutProfiles)
      .set({ ...data, updated_at: new Date() })
      .where(condition)
      .returning();

    if (row) {
      await this.invalidateForPage(row.user_id, row.page);
    }
    return row!;
  }

  async delete(id: string, userId?: string): Promise<void> {
    const condition = userId
      ? and(eq(layoutProfiles.id, id), eq(layoutProfiles.user_id, userId))
      : eq(layoutProfiles.id, id);

    const [row] = await this.db
      .select({ user_id: layoutProfiles.user_id, page: layoutProfiles.page })
      .from(layoutProfiles)
      .where(condition)
      .limit(1);

    await this.db.delete(layoutProfiles).where(condition);

    if (row) {
      await this.invalidateForPage(row.user_id, row.page);
    }
  }

  async setDefault(userId: string, page: string, profileId: string): Promise<void> {
    // Unmark all current defaults for this user+page
    await this.db
      .update(layoutProfiles)
      .set({ is_default: false, updated_at: new Date() })
      .where(
        and(
          eq(layoutProfiles.user_id, userId),
          eq(layoutProfiles.page, page),
          eq(layoutProfiles.is_default, true),
        ),
      );

    // Mark the chosen profile as default
    await this.db
      .update(layoutProfiles)
      .set({ is_default: true, updated_at: new Date() })
      .where(eq(layoutProfiles.id, profileId));

    await this.invalidateForPage(userId, page);
  }

  async findById(id: string): Promise<LayoutProfile | null> {
    const [row] = await this.db
      .select()
      .from(layoutProfiles)
      .where(eq(layoutProfiles.id, id))
      .limit(1);
    return row ?? null;
  }

  private async invalidateForPage(userId: string | null, page: string): Promise<void> {
    if (userId) {
      await this.invalidate(`user:${userId}:page:${page}`);
    }
    await this.invalidate(`defaults:${page}`);
    await this.invalidate(`shared:${page}`);
  }
}
