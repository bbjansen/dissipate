import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'dp_epsilon_ledger' })
@Index('idx_dp_ledger_day', ['day'])
export class DpEpsilonLedger {
  @PrimaryColumn({ name: 'collector_id', type: 'uuid' })
  collector_id: string;

  @PrimaryColumn({ name: 'day', type: 'date' })
  day: string;

  @Column({
    name: 'epsilon_spent',
    type: 'decimal',
    precision: 14,
    scale: 6,
    default: 0,
  })
  epsilon_spent: string;

  @Column({
    name: 'epsilon_cap',
    type: 'decimal',
    precision: 14,
    scale: 6,
    nullable: true,
  })
  epsilon_cap: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
