import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * `entity_mentions` is referenced by repositories but no Drizzle schema or
 * canonical migration ever created the table. Columns are derived from the
 * sibling `campaign_entities` shape in `entities.schema.ts` and from repo
 * usages — see `apps/api/src/app/modules/entities/entities.repository.ts`.
 * Migration must be authored as part of phase 2.
 */
@Entity({ name: 'entity_mentions' })
@Index('idx_entity_mentions_entity', ['entity_id'])
@Index('idx_entity_mentions_observation', ['observation_id'])
export class EntityMention {
  @PrimaryGeneratedColumn('uuid', { name: 'entity_mention_id' })
  entity_mention_id: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entity_id: string;

  @Column({ name: 'observation_id', type: 'uuid' })
  observation_id: string;

  @Column({ name: 'mention_type', type: 'text', nullable: true })
  mention_type: string | null;

  @Column({ name: 'confidence', type: 'real', nullable: true })
  confidence: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
