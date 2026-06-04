import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * `events_log` is a TimescaleDB hypertable partitioned by `received_at`.
 * The composite primary key (event_id, received_at) is required because
 * the partition key must be part of every unique constraint. Conversion
 * to a hypertable happens in a raw SQL migration — TypeORM does not manage it.
 */
@Entity({ name: 'events_log' })
@Index('idx_events_collector', ['collector_id', 'received_at'])
// Hash indexes (idx_events_payload_hash) are created via raw SQL migration.
export class EventLog {
  @PrimaryColumn({ name: 'event_id', type: 'uuid', default: () => 'gen_random_uuid()' })
  event_id: string;

  @PrimaryColumn({ name: 'received_at', type: 'timestamptz', default: () => 'now()' })
  received_at: Date;

  @Column({ name: 'collector_id', type: 'uuid' })
  collector_id: string;

  @Column({ name: 'platform', type: 'text' })
  platform: string;

  @Column({ name: 'platform_post_id', type: 'text' })
  platform_post_id: string;

  @Column({ name: 'event_type', type: 'text' })
  event_type: string;

  @Column({ name: 'payload_hash', type: 'text' })
  payload_hash: string;

  @Column({ name: 'payload_size', type: 'integer' })
  payload_size: number;

  @Column({ name: 'deduplicated', type: 'boolean', default: false })
  deduplicated: boolean;

  @Column({ name: 'observation_id', type: 'uuid', nullable: true })
  observation_id: string | null;

  @Column({ name: 'processing_ms', type: 'integer', nullable: true })
  processing_ms: number | null;

  @Column({ name: 'collector_overlap', type: 'smallint', default: 0 })
  collector_overlap: number;

  @Column({ name: 'raw_payload', type: 'jsonb', nullable: true })
  raw_payload: Record<string, unknown> | null;
}
