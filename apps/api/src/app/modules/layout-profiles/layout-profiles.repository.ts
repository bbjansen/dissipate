import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository, IsNull } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { LayoutProfile } from '@dissipate/infrastructure/database/entities/layout-profile.entity';

type LayoutProfileInsert = Partial<LayoutProfile>;

const CACHE_TTL_MS = 15_000;

@Injectable()
export class LayoutProfileRepository extends BaseRepository {
  protected readonly cachePrefix = 'layout-profile';

  constructor(
    @InjectRepository(LayoutProfile) private readonly repo: Repository<LayoutProfile>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async findByUserAndPage(userId: string, page: string): Promise<LayoutProfile[]> {
    return this.cached<LayoutProfile[]>(`user:${userId}:page:${page}`, CACHE_TTL_MS, async () => {
      return this.repo.find({ where: { user_id: userId, page } });
    });
  }

  async findDefaults(page: string): Promise<LayoutProfile[]> {
    return this.cached<LayoutProfile[]>(`defaults:${page}`, CACHE_TTL_MS, async () => {
      return this.repo.find({ where: { page, user_id: IsNull() } });
    });
  }

  async findShared(page: string): Promise<LayoutProfile[]> {
    return this.cached<LayoutProfile[]>(`shared:${page}`, CACHE_TTL_MS, async () => {
      return this.repo.find({ where: { page, is_shared: true } });
    });
  }

  async create(data: LayoutProfileInsert): Promise<LayoutProfile> {
    const entity = this.repo.create(data);
    const row = await this.repo.save(entity);
    await this.invalidateForPage(data.user_id ?? null, data.page!);
    return row;
  }

  async update(
    id: string,
    data: Record<string, unknown>,
    userId?: string,
  ): Promise<LayoutProfile> {
    const where: FindOptionsWhere<LayoutProfile> = { id };
    if (userId) where.user_id = userId;

    const result = await this.repo.update(
      where,
      { ...data, updated_at: new Date() } as QueryDeepPartialEntity<LayoutProfile>,
    );
    // If no rows matched the scoped `where` clause (e.g. userId mismatch on a
    // user-scoped update), return null instead of reading back via id only —
    // reading by id alone would leak rows belonging to other users.
    if (!result.affected) return null as unknown as LayoutProfile;
    const row = await this.repo.findOne({ where });
    if (row) {
      await this.invalidateForPage(row.user_id, row.page);
    }
    return row as LayoutProfile;
  }

  async delete(id: string, userId?: string): Promise<void> {
    const where: FindOptionsWhere<LayoutProfile> = { id };
    if (userId) where.user_id = userId;

    const row = await this.repo.findOne({
      where,
      select: ['user_id', 'page'],
    });

    await this.repo.delete(where);

    if (row) {
      await this.invalidateForPage(row.user_id, row.page);
    }
  }

  async setDefault(userId: string, page: string, profileId: string): Promise<void> {
    // Unmark all current defaults for this user+page
    await this.repo.update(
      { user_id: userId, page, is_default: true },
      { is_default: false, updated_at: new Date() },
    );

    // Mark the chosen profile as default
    await this.repo.update({ id: profileId }, { is_default: true, updated_at: new Date() });

    await this.invalidateForPage(userId, page);
  }

  async findById(id: string): Promise<LayoutProfile | null> {
    return this.repo.findOne({ where: { id } });
  }

  private async invalidateForPage(userId: string | null, page: string): Promise<void> {
    if (userId) {
      await this.invalidate(`user:${userId}:page:${page}`);
    }
    await this.invalidate(`defaults:${page}`);
    await this.invalidate(`shared:${page}`);
  }
}
