import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'generated_reports' })
@Index('idx_generated_reports_schedule', ['schedule_id'])
@Index('idx_generated_reports_template', ['template'])
@Index('idx_generated_reports_created', ['created_at'])
export class GeneratedReport {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'schedule_id', type: 'uuid', nullable: true })
  schedule_id: string | null;

  @Column({ name: 'template', type: 'text' })
  template: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'html_content', type: 'text' })
  html_content: string;

  @Column({ name: 'metadata', type: 'jsonb', default: () => "'{}'::jsonb" })
  metadata: Record<string, unknown>;

  @Column({ name: 'generated_by', type: 'text', nullable: true })
  generated_by: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
