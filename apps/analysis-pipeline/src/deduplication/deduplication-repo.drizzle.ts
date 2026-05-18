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
  private lastPayload: ObservationPayload | null = null;

  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async upsertObservation(payload: ObservationPayload): Promise<UpsertResult> {
    this.lastPayload = payload;

    // The API ingestion service already inserts into observations before publishing
    // to ingest.valid. The dedup worker checks if this is the first time we've seen
    // this observation from this specific message (collector_count = 1 means the API
    // just inserted it, so it's new to the analysis pipeline).
    const existing = await this.db
      .select({ collector_count: observations.collector_count })
      .from(observations)
      .where(
        and(
          eq(observations.platform, payload.platform),
          eq(observations.platform_post_id, payload.platform_post_id),
        ),
      )
      .limit(1);

    if (existing.length === 0) {
      // Observation was not inserted by the API (shouldn't happen in normal flow,
      // but handle gracefully)
      console.log(`[DeduplicationRepo] observation not found in DB, treating as new`);
      return { isNew: true };
    }

    const count = existing[0].collector_count ?? 1;
    const isNew = count === 1;

    if (!isNew) {
      // Increment collector_count for subsequent submissions
      await this.db
        .update(observations)
        .set({
          collector_count: sql`${observations.collector_count} + 1`,
          last_seen_at: sql`now()`,
          updated_at: sql`now()`,
        })
        .where(
          and(
            eq(observations.platform, payload.platform),
            eq(observations.platform_post_id, payload.platform_post_id),
          ),
        );
    }

    console.log(`[DeduplicationRepo] check result: collector_count=${count} isNew=${isNew}`);
    return { isNew };
  }

  async insertEvent(event: {
    observation_id: string;
    event_type: string;
    deduplicated: boolean;
  }): Promise<void> {
    const payload = this.lastPayload;
    const payloadJson = payload ? JSON.stringify(payload) : '{}';
    const payloadHash = createHash('sha256').update(payloadJson).digest('hex');

    await this.db.insert(events).values({
      collector_id:     payload?.collector_id ?? '00000000-0000-0000-0000-000000000000',
      platform:         payload?.platform ?? 'unknown',
      platform_post_id: payload?.platform_post_id ?? 'unknown',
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
