import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'campaign_observations' })
export class CampaignObservation {
  @PrimaryColumn({ name: 'campaign_id', type: 'uuid' })
  campaign_id: string;

  @PrimaryColumn({ name: 'observation_id', type: 'uuid' })
  observation_id: string;

  @CreateDateColumn({ name: 'added_at', type: 'timestamptz' })
  added_at: Date;

  @Column({ name: 'collector_id', type: 'text', nullable: true })
  collector_id: string | null;

  @Column({ name: 'trust_weight', type: 'real', nullable: true })
  trust_weight: number | null;

  @Column({
    name: 'layer1_flags',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  layer1_flags: string[];
}
