import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'dashboard_users' })
@Index('idx_dashboard_users_email', ['email'])
@Index('idx_dashboard_users_role', ['role'])
export class DashboardUser {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'email', type: 'text', unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'text' })
  password_hash: string;

  @Column({ name: 'role', type: 'text', default: 'analyst' })
  role: string;

  @Column({ name: 'display_name', type: 'text', nullable: true })
  display_name: string | null;

  @Column({ name: 'trust_score_band', type: 'text', default: 'C', nullable: true })
  trust_score_band: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
