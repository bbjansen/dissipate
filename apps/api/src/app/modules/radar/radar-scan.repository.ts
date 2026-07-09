import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { FlaggedAccountResponse, RadarScanReportEntryResponse } from './dto/radar-scan.dto';

/** An account in the user's observed network, evaluated during a scan. */
export interface ObservedAccountRow {
  platform_author_id: string;
  automation_score: number | null;
  coordination_score: number | null;
}

/** A radar_scans row, mapped to camel-friendly JS types. */
export interface ScanRow {
  scan_id: string;
  status: string;
  requested_at: Date;
  started_at: Date | null;
  completed_at: Date | null;
  accounts_scanned: number;
  threats_found: number;
  duration_ms: number;
}

interface RawScanRow {
  scan_id: string;
  status: string;
  requested_at: Date | string;
  started_at: Date | string | null;
  completed_at: Date | string | null;
  accounts_scanned: number | string;
  threats_found: number | string;
  duration_ms: number | string;
}

/** Aggregate account-observation counts for network-coverage math. */
export interface ObservedNetworkCounts {
  observed_count: number;
}

/** Terminal metrics recorded when a scan finishes. */
export interface ScanCompletion {
  accountsScanned: number;
  threatsFound: number;
  durationMs: number;
  results: FlaggedAccountResponse[];
}

/**
 * Data access for Radar scans. Owns the raw SQL over `radar_scans`, the
 * observed-network join (community_users → collector → observations →
 * accounts), the personal-threat join (radar_events → accounts), and the
 * cross-user global-threat aggregation.
 */
@Injectable()
export class RadarScanRepository {
  private static readonly THREAT_THRESHOLD = 0.7;

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  // -- Scan lifecycle --------------------------------------------------------

  async createPending(userId: string): Promise<string> {
    const rows: Array<{ scan_id: string }> = await this.ds.query(
      `INSERT INTO radar_scans (user_id, status)
       VALUES ($1, 'pending')
       RETURNING scan_id`,
      [userId]
    );
    return rows[0]!.scan_id;
  }

  async markInProgress(scanId: string): Promise<void> {
    await this.ds.query(
      `UPDATE radar_scans
       SET status = 'in_progress', started_at = now()
       WHERE scan_id = $1`,
      [scanId]
    );
  }

  async markComplete(scanId: string, result: ScanCompletion): Promise<void> {
    await this.ds.query(
      `UPDATE radar_scans
       SET status = 'complete',
           completed_at = now(),
           accounts_scanned = $2,
           threats_found = $3,
           duration_ms = $4,
           results_json = $5::jsonb
       WHERE scan_id = $1`,
      [
        scanId,
        result.accountsScanned,
        result.threatsFound,
        result.durationMs,
        JSON.stringify(result.results),
      ]
    );
  }

  async markFailed(scanId: string, message: string): Promise<void> {
    await this.ds.query(
      `UPDATE radar_scans
       SET status = 'failed', completed_at = now(), error = $2
       WHERE scan_id = $1`,
      [scanId, message]
    );
  }

  async findLatestForUser(userId: string): Promise<ScanRow | null> {
    const rows: RawScanRow[] = await this.ds.query(
      `SELECT scan_id, status, requested_at, started_at, completed_at,
              accounts_scanned, threats_found, duration_ms
       FROM radar_scans
       WHERE user_id = $1
       ORDER BY requested_at DESC
       LIMIT 1`,
      [userId]
    );
    return rows[0] ? this.mapScanRow(rows[0]) : null;
  }

  async findHistoryForUser(userId: string, limit: number): Promise<RadarScanReportEntryResponse[]> {
    const rows: RawScanRow[] = await this.ds.query(
      `SELECT scan_id, status, requested_at, started_at, completed_at,
              accounts_scanned, threats_found, duration_ms
       FROM radar_scans
       WHERE user_id = $1
       ORDER BY requested_at DESC
       LIMIT $2`,
      [userId, limit]
    );
    return rows.map((row) => {
      const scan = this.mapScanRow(row);
      return {
        scan_id: scan.scan_id,
        // started_at is null while pending; fall back to requested_at so the
        // report never emits a null timestamp.
        started_at: (scan.started_at ?? scan.requested_at).toISOString(),
        accounts_scanned: scan.accounts_scanned,
        threats_found: scan.threats_found,
        duration_ms: scan.duration_ms,
      };
    });
  }

  // -- Scan evaluation input -------------------------------------------------

  /**
   * The distinct accounts the user has observed: every account whose posts
   * were first collected by the user's collector, plus any account matching a
   * `handle`/`author` watchlist target. Soft-deleted accounts are excluded.
   */
  async findObservedAccounts(userId: string): Promise<ObservedAccountRow[]> {
    const rows: Array<{
      platform_author_id: string;
      automation_score: number | string | null;
      coordination_score: number | string | null;
    }> = await this.ds.query(
      `SELECT DISTINCT a.platform_author_id, a.automation_score, a.coordination_score
       FROM accounts a
       WHERE a.deleted_at IS NULL
         AND (
           a.platform_author_id IN (
             SELECT o.platform_author_id
             FROM observations o
             JOIN community_users cu ON cu.collector_id = o.first_collector_id
             WHERE cu.id = $1
               AND o.deleted_at IS NULL
           )
           OR a.platform_author_id IN (
             SELECT w.item_value
             FROM radar_watchlists w
             WHERE w.user_id = $1
               AND w.item_type IN ('author', 'handle', 'account')
           )
         )`,
      [userId]
    );
    return rows.map((r) => ({
      platform_author_id: r.platform_author_id,
      automation_score: r.automation_score != null ? Number(r.automation_score) : null,
      coordination_score: r.coordination_score != null ? Number(r.coordination_score) : null,
    }));
  }

  // -- Threat read models ----------------------------------------------------

  /**
   * The user's flagged accounts: distinct accounts referenced by the user's
   * radar_events, joined to their current scores. One row per account, keyed
   * to the most recent event so severity + flagged_at reflect the latest hit.
   */
  async findPersonalThreats(userId: string): Promise<FlaggedAccountResponse[]> {
    const rows: Array<{
      handle: string;
      severity: string;
      automation_score: number | string | null;
      coordination_score: number | string | null;
      reason_summary: string | null;
      flagged_at: Date | string | null;
    }> = await this.ds.query(
      `SELECT DISTINCT ON (handle)
         COALESCE(e.detection_data->>'platform_author_id', e.title) AS handle,
         e.severity,
         a.automation_score,
         a.coordination_score,
         e.body AS reason_summary,
         e.created_at AS flagged_at
       FROM radar_events e
       LEFT JOIN accounts a
         ON a.platform_author_id = e.detection_data->>'platform_author_id'
       WHERE e.user_id = $1
         AND e.alert_type = 'threat_account'
       ORDER BY handle, e.created_at DESC`,
      [userId]
    );
    return rows.map((r) => this.mapFlagged(r));
  }

  /**
   * PRIVACY: cross-user aggregation. To avoid leaking who observed whom, this
   * ranks accounts purely by how many DISTINCT users flagged them and by their
   * public automation/coordination scores. No `user_id` is returned and no
   * per-user detail is exposed — only the aggregate flag count and the
   * account's own (already public) threat scores.
   */
  async findGlobalThreats(limit: number): Promise<FlaggedAccountResponse[]> {
    const rows: Array<{
      handle: string;
      severity: string;
      automation_score: number | string | null;
      coordination_score: number | string | null;
      flag_count: number | string;
      flagged_at: Date | string | null;
    }> = await this.ds.query(
      `SELECT
         COALESCE(e.detection_data->>'platform_author_id', e.title) AS handle,
         MAX(e.severity) AS severity,
         MAX(a.automation_score) AS automation_score,
         MAX(a.coordination_score) AS coordination_score,
         COUNT(DISTINCT e.user_id) AS flag_count,
         MAX(e.created_at) AS flagged_at
       FROM radar_events e
       LEFT JOIN accounts a
         ON a.platform_author_id = e.detection_data->>'platform_author_id'
       WHERE e.alert_type = 'threat_account'
       GROUP BY handle
       ORDER BY flag_count DESC,
                GREATEST(COALESCE(MAX(a.automation_score), 0),
                         COALESCE(MAX(a.coordination_score), 0)) DESC
       LIMIT $1`,
      [limit]
    );
    return rows.map((r) => this.mapFlagged({ ...r, reason_summary: null }));
  }

  // -- Network aggregation ---------------------------------------------------

  /** Count of distinct accounts the user has observed (for coverage math). */
  async countObservedAccounts(userId: string): Promise<number> {
    const rows: Array<{ observed_count: string }> = await this.ds.query(
      `SELECT COUNT(DISTINCT o.platform_author_id) AS observed_count
       FROM observations o
       JOIN community_users cu ON cu.collector_id = o.first_collector_id
       WHERE cu.id = $1
         AND o.deleted_at IS NULL`,
      [userId]
    );
    return Number(rows[0]?.observed_count ?? 0);
  }

  static get threatThreshold(): number {
    return RadarScanRepository.THREAT_THRESHOLD;
  }

  // -- Mappers ---------------------------------------------------------------

  private mapScanRow(row: RawScanRow): ScanRow {
    return {
      scan_id: row.scan_id,
      status: row.status,
      requested_at: new Date(row.requested_at),
      started_at: row.started_at ? new Date(row.started_at) : null,
      completed_at: row.completed_at ? new Date(row.completed_at) : null,
      accounts_scanned: Number(row.accounts_scanned),
      threats_found: Number(row.threats_found),
      duration_ms: Number(row.duration_ms),
    };
  }

  private mapFlagged(r: {
    handle: string;
    severity: string;
    automation_score: number | string | null;
    coordination_score: number | string | null;
    reason_summary: string | null;
    flagged_at: Date | string | null;
  }): FlaggedAccountResponse {
    return {
      handle: r.handle,
      severity: r.severity,
      automation_score: r.automation_score != null ? Number(r.automation_score) : 0,
      coordination_score: r.coordination_score != null ? Number(r.coordination_score) : 0,
      reason_summary: r.reason_summary,
      flagged_at: r.flagged_at ? new Date(r.flagged_at).toISOString() : null,
    };
  }
}
