import { Injectable, Inject } from '@nestjs/common';
import { eq, and, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { observations } from '../../../../../../../infrastructure/database/schema/observations.schema';
import { PlatformType } from '../../../../../../../libs/domain/src/enums/platform-type.enum';

export type NewObservation = typeof observations.$inferInsert;
export type Observation = typeof observations.$inferSelect;

@Injectable()
export class ObservationRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async insert(data: NewObservation): Promise<Observation | null> {
    const [row] = await this.db
      .insert(observations)
      .values(data)
      .onConflictDoNothing({ target: [observations.platform, observations.platform_post_id] })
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
