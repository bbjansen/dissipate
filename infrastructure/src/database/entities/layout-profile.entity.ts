import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'layout_profiles' })
@Index('idx_layout_profiles_user_page', ['user_id', 'page'])
@Index('idx_layout_profiles_role', ['role_default'])
export class LayoutProfile {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  user_id: string | null;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'page', type: 'text' })
  page: string;

  @Column({ name: 'layout_type', type: 'text', default: 'grid' })
  layout_type: string;

  @Column({ name: 'layout_data', type: 'jsonb', default: () => "'{}'::jsonb" })
  layout_data: Record<string, unknown>;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  is_default: boolean;

  @Column({ name: 'is_shared', type: 'boolean', default: false })
  is_shared: boolean;

  @Column({ name: 'role_default', type: 'text', nullable: true })
  role_default: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
