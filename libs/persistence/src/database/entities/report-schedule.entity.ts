import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'report_schedules' })
@Index('idx_report_schedules_template', ['template'])
@Index('idx_report_schedules_enabled', ['enabled', 'next_run_at'])
export class ReportSchedule {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'template', type: 'text' })
  template: string;

  @Column({ name: 'schedule', type: 'text' })
  schedule: string;

  @Column({ name: 'enabled', type: 'boolean', default: true, nullable: true })
  enabled: boolean | null;

  @Column({ name: 'last_run_at', type: 'timestamptz', nullable: true })
  last_run_at: Date | null;

  @Column({ name: 'next_run_at', type: 'timestamptz', nullable: true })
  next_run_at: Date | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ name: 'filters', type: 'jsonb', default: () => "'{}'::jsonb" })
  filters: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
