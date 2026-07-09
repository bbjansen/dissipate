import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * `entities` table — no canonical TypeORM migration creates it yet. The
 * migration must be generated as a follow-up to the Drizzle removal.
 */
@Entity({ name: 'entities' })
@Index('idx_entities_type', ['entity_type'])
@Index('idx_entities_mention_count', ['mention_count'])
@Index('idx_entities_normalized', ['normalized'])
export class EntityRecord {
  @PrimaryGeneratedColumn('uuid', { name: 'entity_id' })
  entity_id: string;

  @Column({ name: 'entity_type', type: 'text' })
  entity_type: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'normalized', type: 'text', nullable: true })
  normalized: string | null;

  @Column({ name: 'aliases', type: 'text', array: true, nullable: true })
  aliases: string[] | null;

  @Column({ name: 'first_seen_at', type: 'timestamptz', nullable: true })
  first_seen_at: Date | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  last_seen_at: Date | null;

  @Column({ name: 'mention_count', type: 'integer', default: 0 })
  mention_count: number;

  // Distinct accounts that have mentioned this entity — a spam-resistant
  // salience signal (raw mention_count rewards one account repeating an entity).
  @Column({ name: 'unique_accounts', type: 'integer', default: 0 })
  unique_accounts: number;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
