import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { events } from '../../../../../../../infrastructure/database/schema/events.schema';

export type NewEvent = typeof events.$inferInsert;
export type Event = typeof events.$inferSelect;

@Injectable()
export class EventRepository extends BaseRepository {
  protected readonly cachePrefix = 'event';

  async insert(data: NewEvent): Promise<Event> {
    const [row] = await this.db.insert(events).values(data).returning();
    return row!;
  }

  async findByPayloadHash(payloadHash: string): Promise<Event | null> {
    const [row] = await this.db
      .select()
      .from(events)
      .where(eq(events.payload_hash, payloadHash))
      .limit(1);
    return row ?? null;
  }
}
