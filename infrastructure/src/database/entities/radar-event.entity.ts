import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'radar_events' })
@Index('idx_radar_events_user_created', ['user_id', 'created_at'])
@Index('idx_radar_events_watchlist_item', ['watchlist_item_id'])
export class RadarEvent {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  @Column({ name: 'watchlist_item_id', type: 'uuid', nullable: true })
  watchlist_item_id: string | null;

  @Column({ name: 'alert_type', type: 'text' })
  alert_type: string;

  @Column({ name: 'severity', type: 'text' })
  severity: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'body', type: 'text' })
  body: string;

  @Column({ name: 'detection_data', type: 'jsonb', default: () => "'{}'::jsonb" })
  detection_data: Record<string, unknown>;

  @Column({ name: 'channel', type: 'text', nullable: true })
  channel: string | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  delivered_at: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
