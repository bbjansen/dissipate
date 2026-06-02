import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'selector_configs' })
@Index('uq_selector_configs_platform_version', ['platform', 'version'], { unique: true })
export class SelectorConfig {
  @PrimaryGeneratedColumn('uuid', { name: 'config_id' })
  config_id: string;

  @Column({ name: 'platform', type: 'text' })
  platform: string;

  @Column({ name: 'version', type: 'integer', default: 1 })
  version: number;

  @Column({ name: 'selectors', type: 'jsonb' })
  selectors: Record<string, unknown>;

  @CreateDateColumn({ name: 'published_at', type: 'timestamptz' })
  published_at: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
