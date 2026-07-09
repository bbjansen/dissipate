import { Injectable } from '@nestjs/common';
import { GraphQueryReadModel } from './graph-query.read-model';
import { RadarScanRepository } from './radar-scan.repository';
import type { RadarNetworkStateResponse } from './dto/radar-scan.dto';

/**
 * Assembles {@link RadarNetworkStateResponse} for GET /v1/radar/network.
 *
 * Coverage numbers come from the graph-sync projection (`user_graph` vs. the
 * user's X follower/following totals). `scanned_count` / `flagged_count` are
 * augmented with the user's observed-account footprint and their most recent
 * scan's threat count so the panel reflects Radar-scan activity, not only
 * graph sync.
 */
@Injectable()
export class RadarNetworkReadModel {
  constructor(
    private readonly graphQuery: GraphQueryReadModel,
    private readonly scanRepo: RadarScanRepository
  ) {}

  async getNetworkState(userId: string): Promise<RadarNetworkStateResponse> {
    const [coverage, summary, observedCount, latestScan] = await Promise.all([
      this.graphQuery.getScanCoverage(userId),
      this.graphQuery.getGraphSummary(userId),
      this.scanRepo.countObservedAccounts(userId),
      this.scanRepo.findLatestForUser(userId),
    ]);

    // scanned_count reflects the broader of graph-sync coverage and the
    // observed-account footprint the Radar scanner evaluates.
    const scannedCount = Math.max(coverage.scanned_count, observedCount);

    // Prefer the latest completed scan's threat count; fall back to the
    // graph-sync flagged count when no scan has run yet.
    const flaggedCount =
      latestScan?.status === 'complete' ? latestScan.threats_found : summary.flagged_count;

    return {
      scanned_count: scannedCount,
      scan_coverage_pct: coverage.scan_coverage_pct,
      total_network_size: coverage.total_network_size,
      scanned_followers: coverage.scanned_followers,
      scanned_following: coverage.scanned_following,
      followers_count: summary.followers_count,
      following_count: summary.following_count,
      flagged_count: flaggedCount,
      total_followers: coverage.total_followers,
      total_following: coverage.total_following,
    };
  }
}
