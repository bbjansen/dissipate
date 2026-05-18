import { Injectable, Optional } from '@nestjs/common';
import { eq, and, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { observations } from '../../../../../../../infrastructure/database/schema/observations.schema';
import { PlatformType } from '../../../../../../../libs/domain/src/enums/platform-type.enum';

export type NewObservation = typeof observations.$inferInsert;
export type Observation = typeof observations.$inferSelect;

@Injectable()
export class ObservationRepository extends BaseRepository {
  protected readonly cachePrefix = 'observation';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async insert(data: NewObservation): Promise<Observation | null> {
    const [row] = await this.db
      .insert(observations)
      .values(data)
      .onConflictDoNothing()
      .returning();
    return row ?? null;
  }

  async incrementCollectorOverlap(platform: PlatformType, platformPostId: string): Promise<void> {
    await this.db
      .update(observations)
      .set({
        collector_count: sql`${observations.collector_count} + 1`,
        last_seen_at: sql`now()`,
        updated_at: sql`now()`,
      })
      .where(and(eq(observations.platform, platform), eq(observations.platform_post_id, platformPostId)));
  }
}
