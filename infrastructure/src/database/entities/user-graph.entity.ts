import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { PLATFORM_TYPE_VALUES, PlatformType } from './enums';

@Entity({ name: 'user_graph' })
@Index('uq_user_graph_user_target', ['user_id', 'target_author_id'], { unique: true })
@Index('idx_user_graph_target_author', ['target_author_id'])
@Index('idx_user_graph_user_rel', ['user_id', 'relationship'])
export class UserGraph {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  @Column({
    name: 'platform',
    type: 'enum',
    enum: PLATFORM_TYPE_VALUES,
    enumName: 'platform_type',
  })
  platform: PlatformType;

  @Column({ name: 'target_author_id', type: 'text' })
  target_author_id: string;

  @Column({ name: 'target_screen_name', type: 'text', nullable: true })
  target_screen_name: string | null;

  @Column({ name: 'target_followers', type: 'integer', nullable: true })
  target_followers: number | null;

  @Column({ name: 'target_following', type: 'integer', nullable: true })
  target_following: number | null;

  @Column({ name: 'target_created_at', type: 'timestamptz', nullable: true })
  target_created_at: Date | null;

  @Column({ name: 'relationship', type: 'text' })
  relationship: string;

  @CreateDateColumn({ name: 'discovered_at', type: 'timestamptz' })
  discovered_at: Date;

  @Column({ name: 'hop_depth', type: 'smallint', default: 0 })
  hop_depth: number;

  @Column({ name: 'source', type: 'text', default: 'graph_sync' })
  source: string;
}
