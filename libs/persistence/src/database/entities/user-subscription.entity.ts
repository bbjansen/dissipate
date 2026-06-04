import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'user_subscriptions' })
@Index('idx_user_subscriptions_user', ['user_id'])
@Index('idx_user_subscriptions_channel', ['channel'])
@Index('idx_user_subscriptions_endpoint', ['endpoint'])
export class UserSubscription {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  @Column({ name: 'endpoint', type: 'text' })
  endpoint: string;

  @Column({ name: 'p256dh', type: 'text' })
  p256dh: string;

  @Column({ name: 'auth', type: 'text' })
  auth: string;

  @Column({ name: 'channel', type: 'text', default: 'web_push' })
  channel: string;

  @Column({ name: 'categories', type: 'jsonb', default: () => "'{}'::jsonb" })
  categories: Record<string, unknown>;

  @Column({ name: 'severity_floor', type: 'text', default: 'medium' })
  severity_floor: string;

  @Column({ name: 'digest_enabled', type: 'boolean', default: true })
  digest_enabled: boolean;

  @Column({ name: 'digest_interval', type: 'integer', default: 300 })
  digest_interval: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expires_at: Date | null;
}
