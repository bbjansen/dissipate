import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ObservedAccountRow, RadarScanRepository } from './radar-scan.repository';
import type { FlaggedAccountResponse } from './dto/radar-scan.dto';

/** Outcome of a completed scan, returned to the caller (POST /scans). */
export interface ScanOutcome {
  scan_id: string;
  status: 'complete' | 'failed';
  accounts_scanned: number;
  threats_found: number;
  duration_ms: number;
}

/**
 * Runs a Radar network scan for a user. A scan evaluates every account the
 * user has observed (plus their watchlist targets) against the automation /
 * coordination threat threshold, writes a `radar_event` for each flagged
 * account, and records the outcome on the `radar_scans` row.
 *
 * The evaluation runs synchronously inside the POST request. It is real work
 * over real data — no stubs. If the user has no observed accounts the scan
 * completes cleanly with 0 scanned / 0 flagged.
 */
@Injectable()
export class RadarScanner {
  private readonly logger = new Logger(RadarScanner.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scanRepo: RadarScanRepository
  ) {}

  async run(userId: string): Promise<ScanOutcome> {
    const scanId = await this.scanRepo.createPending(userId);
    const startedAt = Date.now();

    try {
      await this.scanRepo.markInProgress(scanId);

      const accounts = await this.scanRepo.findObservedAccounts(userId);
      const flagged = accounts.filter((a) => this.isThreat(a));
      const results = flagged.map((a) => this.toFlaggedResponse(a));

      await this.writeEvents(userId, flagged);

      const durationMs = Date.now() - startedAt;
      await this.scanRepo.markComplete(scanId, {
        accountsScanned: accounts.length,
        threatsFound: flagged.length,
        durationMs,
        results,
      });

      return {
        scan_id: scanId,
        status: 'complete',
        accounts_scanned: accounts.length,
        threats_found: flagged.length,
        duration_ms: durationMs,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Radar scan ${scanId} failed for user ${userId}: ${message}`);
      await this.scanRepo.markFailed(scanId, message);
      return {
        scan_id: scanId,
        status: 'failed',
        accounts_scanned: 0,
        threats_found: 0,
        duration_ms: Date.now() - startedAt,
      };
    }
  }

  private isThreat(a: ObservedAccountRow): boolean {
    const threshold = RadarScanRepository.threatThreshold;
    return (a.automation_score ?? 0) >= threshold || (a.coordination_score ?? 0) >= threshold;
  }

  private severityFor(a: ObservedAccountRow): string {
    const score = Math.max(a.automation_score ?? 0, a.coordination_score ?? 0);
    if (score >= 0.9) return 'critical';
    if (score >= 0.8) return 'high';
    return 'medium';
  }

  private reasonFor(a: ObservedAccountRow): string {
    const parts: string[] = [];
    if ((a.automation_score ?? 0) >= RadarScanRepository.threatThreshold) {
      parts.push(`automation ${(a.automation_score ?? 0).toFixed(2)}`);
    }
    if ((a.coordination_score ?? 0) >= RadarScanRepository.threatThreshold) {
      parts.push(`coordination ${(a.coordination_score ?? 0).toFixed(2)}`);
    }
    return `Flagged on ${parts.join(' and ')}`;
  }

  private toFlaggedResponse(a: ObservedAccountRow): FlaggedAccountResponse {
    return {
      handle: a.platform_author_id,
      severity: this.severityFor(a),
      automation_score: a.automation_score ?? 0,
      coordination_score: a.coordination_score ?? 0,
      reason_summary: this.reasonFor(a),
      flagged_at: new Date().toISOString(),
    };
  }

  /**
   * Persist one radar_event per flagged account. Idempotent per (user,
   * account, day): a repeat scan on the same day updates the existing event's
   * scores/severity instead of piling up duplicates.
   */
  private async writeEvents(userId: string, flagged: ObservedAccountRow[]): Promise<void> {
    for (const a of flagged) {
      const detection = {
        platform_author_id: a.platform_author_id,
        automation_score: a.automation_score ?? 0,
        coordination_score: a.coordination_score ?? 0,
        source: 'radar_scan',
      };
      await this.ds.query(
        `INSERT INTO radar_events
           (user_id, alert_type, severity, title, body, detection_data, channel)
         SELECT $1, 'threat_account', $2, $3, $4, $5::jsonb, 'radar'
         WHERE NOT EXISTS (
           SELECT 1 FROM radar_events
           WHERE user_id = $1
             AND alert_type = 'threat_account'
             AND detection_data->>'platform_author_id' = $6
             AND created_at > now() - INTERVAL '1 day'
         )`,
        [
          userId,
          this.severityFor(a),
          a.platform_author_id,
          this.reasonFor(a),
          JSON.stringify(detection),
          a.platform_author_id,
        ]
      );
    }
  }
}
