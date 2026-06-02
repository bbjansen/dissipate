import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'trust_score_history' })
@Index('idx_trust_history_collector', ['collector_id', 'computed_at'])
export class TrustScoreHistory {
  @PrimaryGeneratedColumn('uuid', { name: 'history_id' })
  history_id: string;

  @Column({ name: 'collector_id', type: 'uuid' })
  collector_id: string;

  @Column({ name: 'trust_signal', type: 'real' })
  trust_signal: number;

  @CreateDateColumn({ name: 'computed_at', type: 'timestamptz' })
  computed_at: Date;
}
