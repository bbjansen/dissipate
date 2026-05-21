import { Injectable, Inject } from '@nestjs/common';
import { sql, eq, and } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { observations } from '../../../../infrastructure/database/schema/observations.schema';
import { events } from '../../../../infrastructure/database/schema/events.schema';
import { outbox } from '../../../../infrastructure/database/schema/outbox.schema';
import type { DeduplicationRepository, UpsertResult } from './deduplication.worker';
import type { ObservationPayload } from '../common/observation-payload.interface';
import { createHash } from 'crypto';

@Injectable()
export class DeduplicationRepoDrizzle implements DeduplicationRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async upsertObservation(payload: ObservationPayload): Promise<UpsertResult> {
    // Atomic UPDATE ... RETURNING prevents the race condition where two concurrent
    // messages for the same post_id both see collector_count=1 and both return isNew=true.
    // A single UPDATE atomically increments and returns the new count.
    const updated = await this.db
      .update(observations)
      .set({
        collector_count: sql`${observations.collector_count} + 1`,
        last_seen_at: sql`now()`,
        updated_at: sql`now()`,
      })
      .where(
        and(
          eq(observations.platform, payload.platform as typeof observations.platform.enumValues[number]),
          eq(observations.platform_post_id, payload.platform_post_id),
        ),
      )
      .returning({ collector_count: observations.collector_count });

    if (updated.length === 0) {
      // Observation was not inserted by the API (shouldn't happen in normal flow,
      // but handle gracefully)
      console.log(`[DeduplicationRepo] observation not found in DB, treating as new`);
      return { isNew: true };
    }

    // After the atomic increment, collector_count=2 means we were the first dedup
    // worker to process this (API inserted with count=1, we bumped to 2).
    const count = updated[0].collector_count ?? 2;
    const isNew = count === 2;

    console.log(`[DeduplicationRepo] check result: collector_count=${count} isNew=${isNew}`);
    return { isNew };
  }

  async insertEvent(event: {
    observation_id: string;
    event_type: string;
    deduplicated: boolean;
    payload: ObservationPayload;
  }): Promise<void> {
    const payloadJson = JSON.stringify(event.payload);
    const payloadHash = createHash('sha256').update(payloadJson).digest('hex');

    await this.db.insert(events).values({
      collector_id:     event.payload.collector_id ?? '00000000-0000-0000-0000-000000000000',
      platform:         event.payload.platform ?? 'unknown',
      platform_post_id: event.payload.platform_post_id ?? 'unknown',
      event_type:       event.event_type,
      payload_hash:     payloadHash,
      payload_size:     payloadJson.length,
      deduplicated:     event.deduplicated,
      observation_id:   event.observation_id,
    });
  }

  async insertOutboxEntry(entry: {
    exchange: string;
    routing_key: string;
    payload: unknown;
  }): Promise<void> {
    await this.db.insert(outbox).values({
      exchange:    entry.exchange,
      routing_key: entry.routing_key,
      payload:     entry.payload,
    });
  }
}
