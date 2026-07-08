import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Entity co-occurrence graph: an edge between two entities that appear
 * together, weight = co-occurrence count. Written by cognitive-enrichment
 * and graph-features (upserted on the composite PK). Previously created via
 * runtime `CREATE TABLE IF NOT EXISTS`; now migration-owned
 * (OwnRemainingRuntimeSchema).
 *
 * The FKs to `entities(entity_id)` ON DELETE CASCADE are defined in the
 * migration; `edge_type` here is plain text (the co-occurrence label), not
 * the `public.edge_type` Postgres enum used by the account `edges` table.
 */
@Entity({ name: 'entity_edges' })
@Index('idx_entity_edges_source', ['source_entity_id'])
@Index('idx_entity_edges_target', ['target_entity_id'])
export class EntityEdge {
  @PrimaryColumn({ name: 'source_entity_id', type: 'uuid' })
  source_entity_id: string;

  @PrimaryColumn({ name: 'target_entity_id', type: 'uuid' })
  target_entity_id: string;

  @PrimaryColumn({ name: 'edge_type', type: 'text', default: 'cooccurrence' })
  edge_type: string;

  @Column({ name: 'weight', type: 'integer', default: 1 })
  weight: number;

  @Column({ name: 'first_seen_at', type: 'timestamptz', default: () => 'now()' })
  first_seen_at: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz', default: () => 'now()' })
  last_seen_at: Date;
}
