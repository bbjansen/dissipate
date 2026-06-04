import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { ObservationItemDto } from '../../dto/request/observation-item.dto';

export interface EventLogWriteInput {
  collectorId: string;
  item: ObservationItemDto;
  safePayload: object;
  contentHash: string;
  isDuplicate: boolean;
}

/**
 * Persists a single row into `events_log`. Returns the generated
 * `event_id` so the orchestrator can stitch downstream rows + outbox
 * payload to the same event.
 */
@Injectable()
export class EventLogWriter {
  async write(tx: EntityManager, input: EventLogWriteInput): Promise<string> {
    const rows: Array<{ event_id: string }> = await tx.query(
      `INSERT INTO events_log
         (collector_id, platform, platform_post_id, event_type, payload_hash, payload_size, deduplicated, raw_payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING event_id`,
      [
        input.collectorId,
        input.item.platform,
        input.item.platform_post_id,
        'observation',
        input.contentHash,
        JSON.stringify(input.item).length,
        input.isDuplicate,
        JSON.stringify(input.safePayload),
      ]
    );
    const eventId = rows[0]?.event_id;
    if (!eventId) {
      throw new Error('Failed to insert event_log row');
    }
    return eventId;
  }
}
