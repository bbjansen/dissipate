import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A single Radar network scan for a user. Created when the user requests a scan
 * (POST /v1/radar/scans). The scan evaluates the accounts the user has observed
 * (via their collector's observations) and their watchlist targets against the
 * automation/coordination threat scores, flagging accounts and writing a
 * radar_event per flagged account.
 *
 * `results_json` preserves the flagged-account payload so the scan report and
 * threat panels can be rendered without re-running the evaluation.
 */
@Entity({ name: 'radar_scans' })
@Index('idx_radar_scans_user_requested', ['user_id', 'requested_at'])
export class RadarScan {
  @PrimaryGeneratedColumn('uuid', { name: 'scan_id' })
  scan_id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  // 'pending' | 'in_progress' | 'complete' | 'failed'
  @Column({ name: 'status', type: 'text', default: 'pending' })
  status: string;

  @CreateDateColumn({ name: 'requested_at', type: 'timestamptz' })
  requested_at: Date;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date | null;

  @Column({ name: 'accounts_scanned', type: 'integer', default: 0 })
  accounts_scanned: number;

  @Column({ name: 'threats_found', type: 'integer', default: 0 })
  threats_found: number;

  @Column({ name: 'duration_ms', type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ name: 'results_json', type: 'jsonb', default: () => "'[]'::jsonb" })
  results_json: unknown;

  @Column({ name: 'error', type: 'text', nullable: true })
  error: string | null;
}
