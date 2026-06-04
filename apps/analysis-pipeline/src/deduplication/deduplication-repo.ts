import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { DeduplicationRepository, UpsertResult } from './deduplication.worker';
import type { ObservationPayload } from '../common/observation-payload.interface';
import { createHash } from 'crypto';

@Injectable()
export class DeduplicationRepo implements DeduplicationRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async upsertObservation(payload: ObservationPayload): Promise<UpsertResult> {
    // Atomic UPDATE ... RETURNING prevents the race condition where two concurrent
    // messages for the same post_id both see collector_count=1 and both return isNew=true.
    // A single UPDATE atomically increments and returns the new count.
    const updated: Array<{ collector_count: number | null }> = await this.ds.query(
      `UPDATE observations
       SET collector_count = collector_count + 1,
           last_seen_at = now(),
           updated_at = now()
       WHERE platform = $1 AND platform_post_id = $2
       RETURNING collector_count`,
      [payload.platform, payload.platform_post_id],
    );

    if (updated.length === 0) {
      // Observation was not inserted by the API (shouldn't happen in normal flow,
      // but handle gracefully)
      console.log(`[DeduplicationRepo] observation not found in DB, treating as new`);
      return { isNew: true };
    }

    // After the atomic increment, collector_count=2 means we were the first dedup
    // worker to process this (API inserted with count=1, we bumped to 2).
    const count = updated[0]?.collector_count ?? 2;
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

    await this.ds.query(
      `INSERT INTO events_log
         (collector_id, platform, platform_post_id, event_type, payload_hash, payload_size, deduplicated, observation_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        event.payload.collector_id ?? '00000000-0000-0000-0000-000000000000',
        event.payload.platform ?? 'unknown',
        event.payload.platform_post_id ?? 'unknown',
        event.event_type,
        payloadHash,
        payloadJson.length,
        event.deduplicated,
        event.observation_id,
      ],
    );
  }

  async insertOutboxEntry(entry: {
    exchange: string;
    routing_key: string;
    payload: unknown;
  }): Promise<void> {
    await this.ds.query(
      `INSERT INTO outbox (exchange, routing_key, payload)
       VALUES ($1, $2, $3::jsonb)`,
      [entry.exchange, entry.routing_key, JSON.stringify(entry.payload ?? {})],
    );
  }
}
