import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Junction table mapping campaigns to entities (people, orgs, places).
 * Declared in `infrastructure/database/schema/entities.schema.ts` — no canonical
 * migration exists yet; create alongside the `entities`/`entity_mentions` tables.
 */
@Entity({ name: 'campaign_entities' })
@Index('idx_campaign_entities_entity', ['entity_id'])
@Index('idx_campaign_entities_campaign', ['campaign_id'])
export class CampaignEntity {
  @PrimaryColumn({ name: 'campaign_id', type: 'uuid' })
  campaign_id: string;

  @PrimaryColumn({ name: 'entity_id', type: 'uuid' })
  entity_id: string;

  @Column({ name: 'role', type: 'text', nullable: true })
  role: string | null;

  @Column({ name: 'mention_count', type: 'integer', default: 0 })
  mention_count: number;
}
