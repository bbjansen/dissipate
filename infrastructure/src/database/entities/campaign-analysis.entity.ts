import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'campaign_analysis' })
@Index('idx_campaign_analysis_campaign', ['campaign_id'])
@Index('idx_campaign_analysis_created', ['created_at'])
export class CampaignAnalysis {
  @PrimaryGeneratedColumn('uuid', { name: 'analysis_id' })
  analysis_id: string;

  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaign_id: string | null;

  @Column({ name: 'account_id', type: 'text', nullable: true })
  account_id: string | null;

  @Column({ name: 'trigger_type', type: 'text' })
  trigger_type: string;

  @Column({ name: 'model_used', type: 'text' })
  model_used: string;

  @Column({ name: 'narrative_summary', type: 'text', nullable: true })
  narrative_summary: string | null;

  @Column({ name: 'threat_actor_profile', type: 'jsonb', default: () => "'{}'::jsonb" })
  threat_actor_profile: Record<string, unknown>;

  @Column({
    name: 'tactics_techniques',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  tactics_techniques: string[];

  @Column({ name: 'target_analysis', type: 'jsonb', default: () => "'{}'::jsonb" })
  target_analysis: Record<string, unknown>;

  @Column({
    name: 'recommended_actions',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  recommended_actions: string[];

  @Column({ name: 'confidence_level', type: 'text', default: 'low' })
  confidence_level: string;

  @Column({ name: 'raw_llm_response', type: 'jsonb', default: () => "'{}'::jsonb" })
  raw_llm_response: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
