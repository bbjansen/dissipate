import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'account_score_snapshots' })
@Index('idx_score_snapshots_author', ['platform_author_id', 'computed_at'])
export class AccountScoreSnapshot {
  @PrimaryGeneratedColumn('increment', { name: 'id', type: 'bigint' })
  id: string;

  @Column({ name: 'platform_author_id', type: 'text' })
  platform_author_id: string;

  @Column({ name: 'automation_score', type: 'real' })
  automation_score: number;

  @Column({ name: 'coordination_score', type: 'real' })
  coordination_score: number;

  @CreateDateColumn({ name: 'computed_at', type: 'timestamptz' })
  computed_at: Date;
}
