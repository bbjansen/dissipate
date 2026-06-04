import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { EXCHANGE } from '@dissipate/persistence/database/tokens';

export interface OutboxRawPayload {
  event_id: string;
  collector_id: string;
  tier: string;
  platform: string;
  observation: {
    platform_post_id: string;
    platform_author_id: string;
    platform: string;
    observed_at: string;
    obs_type: string;
    dp_epsilon: number;
  };
  received_at: string;
  extension_version: string;
  content_hash: string;
  is_duplicate: boolean;
  collector_trust_score: number;
  trace_id: null;
}

/**
 * Persists the at-least-once outbox row inside the ingest transaction.
 * The {@link OutboxPublisherJob} (separate cron) drains these rows to
 * RabbitMQ, so even if the broker is down at submit time the message
 * is eventually delivered.
 */
@Injectable()
export class OutboxWriter {
  // eslint-disable-next-line max-params -- writer signature mirrors the SQL contract; routing-key components are inputs, not orchestration state.
  async write(
    tx: EntityManager,
    platform: string,
    tier: number,
    payload: OutboxRawPayload
  ): Promise<void> {
    await tx.query(
      `INSERT INTO outbox (exchange, routing_key, payload)
       VALUES ($1, $2, $3::jsonb)`,
      [EXCHANGE.INGEST_RAW, `${platform}.tier${tier}`, JSON.stringify(payload)]
    );
  }
}
