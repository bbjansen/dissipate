import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'guardian_votes' })
@Index('idx_votes_by_campaign', ['campaign_id', 'created_at'])
@Index('idx_votes_by_guardian', ['guardian_id', 'created_at'])
@Index('idx_votes_transition', ['campaign_id', 'transition_type'])
@Index('uq_guardian_vote', ['campaign_id', 'transition_type', 'guardian_id'], {
  unique: true,
})
export class GuardianVote {
  @PrimaryGeneratedColumn('uuid', { name: 'vote_id' })
  vote_id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaign_id: string;

  @Column({ name: 'transition_type', type: 'text' })
  transition_type: string;

  @Column({ name: 'guardian_id', type: 'text' })
  guardian_id: string;

  @Column({ name: 'vote', type: 'text' })
  vote: string;

  @Column({ name: 'reasoning_note', type: 'text', nullable: true })
  reasoning_note: string | null;

  @Column({ name: 'bridging_score', type: 'real', nullable: true })
  bridging_score: number | null;

  @Column({ name: 'recusal_status', type: 'text', default: 'active' })
  recusal_status: string;

  @Column({ name: 'diversity_met', type: 'boolean', nullable: true })
  diversity_met: boolean | null;

  @Column({ name: 'escalated', type: 'boolean', default: false })
  escalated: boolean;
}
