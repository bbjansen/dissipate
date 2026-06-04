import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'radar_watchlists' })
@Index('idx_radar_watchlists_user', ['user_id'])
@Index('idx_radar_watchlists_item_lookup', ['item_type', 'item_value'])
@Index('idx_radar_watchlists_user_item_unique', ['user_id', 'item_type', 'item_value'], {
  unique: true,
})
export class RadarWatchlist {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  @Column({ name: 'item_type', type: 'text' })
  item_type: string;

  @Column({ name: 'item_value', type: 'text' })
  item_value: string;

  @Column({ name: 'label', type: 'text', nullable: true })
  label: string | null;

  @Column({ name: 'enabled', type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'min_severity', type: 'text', default: 'medium' })
  min_severity: string;

  @Column({ name: 'track_sentiment', type: 'boolean', default: false })
  track_sentiment: boolean;

  @Column({ name: 'volume_threshold', type: 'real', default: 3.0, nullable: true })
  volume_threshold: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
