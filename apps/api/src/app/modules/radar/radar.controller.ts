import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  HttpCode,
  HttpStatus,
  Headers,
  UseGuards,
} from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { ApiKeyGuard } from '../collector-auth/guards/api-key.guard';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { GraphRepository } from './graph.repository';
import { ScanDispatcher } from './scan.dispatcher';
import { ScanIngestion } from './scan.ingestion';
import { CreateWatchlistItemDto } from './dto/create-watchlist-item.dto';
import { UpdateWatchlistItemDto } from './dto/update-watchlist-item.dto';
import { RequestScanDto } from './dto/request-scan.dto';
import { ScanResultPayloadDto } from './dto/scan-result.dto';
import type { WatchlistItemResponse } from './dto/watchlist-item.dto';
import type {
  RadarEventResponse,
  RadarEventStatsResponse,
  RadarTrendDataPoint,
} from './dto/radar-event.dto';
import type {
  NetworkSummaryResponse,
  ThreatsEnvelope,
  ExtensionFlaggedAccount,
  ScanStatusResponse,
} from './dto/scan-summary.dto';

/**
 * Convert a raw flagged-account row into the envelope shape consumed by the extension.
 */
function toExtensionFlaggedAccount(f: {
  screen_name: string | null;
  target_author_id: string;
  automation_score: number | null;
  coordination_score: number | null;
  campaign_ids: string[];
  discovered_at: Date;
}): ExtensionFlaggedAccount {
  const autoScore = f.automation_score ?? 0;
  const coordScore = f.coordination_score ?? 0;
  const maxScore = Math.max(autoScore, coordScore);
  const severity: ExtensionFlaggedAccount['severity'] =
    maxScore >= 0.95 ? 'critical' :
    maxScore >= 0.8  ? 'high' :
    maxScore >= 0.6  ? 'medium' :
                       'low';

  const reasons: string[] = [];
  if (autoScore > 0.7) reasons.push(`automation ${(autoScore * 100).toFixed(0)}%`);
  if (coordScore > 0.7) reasons.push(`coordination ${(coordScore * 100).toFixed(0)}%`);

  return {
    handle: f.screen_name ?? f.target_author_id,
    severity,
    automation_score: autoScore,
    coordination_score: coordScore,
    campaign_ids: f.campaign_ids,
    flagged_at: f.discovered_at.toISOString(),
    reason_summary: reasons.join(', ') || 'Flagged by analysis pipeline',
  };
}

@Controller('v1/radar')
export class RadarController {
  constructor(
    private readonly watchlistRepo: RadarWatchlistRepository,
    private readonly eventRepo: RadarEventRepository,
    private readonly graphRepo: GraphRepository,
    private readonly dispatcher: ScanDispatcher,
    private readonly ingestion: ScanIngestion,
  ) {}

  // -- Scan Endpoints --------------------------------------------------------

  /**
   * POST /v1/radar/scan
   * Request a network scan (graph crawl) for the authenticated user.
   * Requires JWT auth and tier 2+.
   */
  @Post('scan')
  @HttpCode(HttpStatus.ACCEPTED)
  async requestScan(
    @Body() dto: RequestScanDto,
    @Req() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user.sub ?? req.user.id;
    const handle = dto.handle ?? req.user.x_handle;
    const tier = req.user.collector_tier ?? 0;

    if (!handle) {
      return { message: 'No X handle available for scan' };
    }

    await this.dispatcher.requestScan(userId, handle, tier);
    return { message: 'Scan queued' };
  }

  /**
   * GET /v1/radar/scan/status
   * Check the current scan status for the authenticated user.
   */
  @Get('scan/status')
  async getScanStatus(
    @Req() req: any,
  ): Promise<ScanStatusResponse> {
    const userId = req.user.sub ?? req.user.id;
    return this.dispatcher.getScanStatus(userId);
  }

  /**
   * POST /v1/radar/scan/results
   * Internal endpoint: receives crawl results from the data collector.
   * Authenticated via X-API-Key (collector hash), not JWT.
   */
  @Public()
  @UseGuards(ApiKeyGuard)
  @Post('scan/results')
  @HttpCode(HttpStatus.CREATED)
  async ingestScanResults(
    @Body() dto: ScanResultPayloadDto,
    @Headers('x-api-key') _apiKey: string,
  ): Promise<{ inserted: number; flagged: number }> {
    return this.ingestion.ingest(dto);
  }

  /**
   * GET /v1/radar/scan/report
   * Scan history for the authenticated user.
   * Returns an empty array for now (scan history not yet persisted to DB).
   */
  @Get('scan/report')
  async getScanReport(
    @Req() _req: any,
  ): Promise<any[]> {
    // Scan history not yet persisted — return empty for now.
    // When scan results are ingested, we can store a history row.
    return [];
  }

  // -- Network & Threats -----------------------------------------------------

  /**
   * GET /v1/radar/network
   * Get the authenticated user's social graph summary + health score.
   * Includes scan coverage: scanned counts vs total network size from X profile.
   */
  @Get('network')
  async getNetworkSummary(
    @Req() req: any,
  ): Promise<NetworkSummaryResponse> {
    const userId = req.user.sub ?? req.user.id;
    const [summary, status, coverage] = await Promise.all([
      this.graphRepo.getGraphSummary(userId),
      this.dispatcher.getScanStatus(userId),
      this.graphRepo.getScanCoverage(userId),
    ]);

    return {
      user_id: userId,
      followers_count: summary.followers_count,
      following_count: summary.following_count,
      flagged_count: summary.flagged_count,
      last_synced_at: status.completed_at,
      sync_status: status.status,
      total_network_size: coverage.total_network_size,
      total_followers: coverage.total_followers,
      total_following: coverage.total_following,
      scanned_count: coverage.scanned_count,
      scanned_followers: coverage.scanned_followers,
      scanned_following: coverage.scanned_following,
      scan_coverage_pct: coverage.scan_coverage_pct,
    };
  }

  /**
   * GET /v1/radar/threats
   * Get flagged accounts — merges the user's personal graph with global top threats.
   * Returns { accounts: FlaggedAccount[] } matching the extension's expected format.
   * Deduplicates by target_author_id so personal entries take priority.
   */
  @Get('threats')
  async getThreats(
    @Req() req: any,
  ): Promise<ThreatsEnvelope> {
    const userId = req.user.sub ?? req.user.id;

    const [personal, global] = await Promise.all([
      this.graphRepo.getFlaggedAccounts(userId),
      this.graphRepo.getGlobalThreats(200),
    ]);

    // Personal entries take priority — index by author ID
    const seen = new Set<string>();
    const merged: ExtensionFlaggedAccount[] = [];

    for (const f of personal) {
      seen.add(f.target_author_id);
      merged.push(toExtensionFlaggedAccount(f));
    }

    for (const f of global) {
      if (seen.has(f.target_author_id)) continue;
      seen.add(f.target_author_id);
      merged.push(toExtensionFlaggedAccount(f));
    }

    return { accounts: merged };
  }

  /**
   * GET /v1/radar/threats/global
   * Public endpoint — returns top 50 globally flagged accounts without authentication.
   * Enables Tier 1 users (no JWT) to get basic overlay protection.
   */
  @Public()
  @Get('threats/global')
  async getGlobalThreats(): Promise<ThreatsEnvelope> {
    const global = await this.graphRepo.getGlobalThreats(50);
    return {
      accounts: global.map(toExtensionFlaggedAccount),
    };
  }

  // -- Watchlist CRUD --------------------------------------------------------

  @Get('watchlists')
  async listWatchlists(@Req() req: any): Promise<WatchlistItemResponse[]> {
    const userId = req.user.sub ?? req.user.id;
    return this.watchlistRepo.findAllForUser(userId);
  }

  @Post('watchlists')
  @HttpCode(HttpStatus.CREATED)
  async createWatchlistItem(
    @Body() dto: CreateWatchlistItemDto,
    @Req() req: any,
  ): Promise<WatchlistItemResponse> {
    const userId = req.user.sub ?? req.user.id;
    return this.watchlistRepo.create(userId, dto);
  }

  @Put('watchlists/:id')
  async updateWatchlistItem(
    @Param('id') id: string,
    @Body() dto: UpdateWatchlistItemDto,
    @Req() req: any,
  ): Promise<WatchlistItemResponse | null> {
    const userId = req.user.sub ?? req.user.id;
    return this.watchlistRepo.update(userId, id, dto);
  }

  @Delete('watchlists/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWatchlistItem(
    @Param('id') id: string,
    @Req() req: any,
  ): Promise<void> {
    const userId = req.user.sub ?? req.user.id;
    await this.watchlistRepo.delete(userId, id);
  }

  // -- Radar Events ----------------------------------------------------------

  @Get('events')
  async listEvents(
    @Req() req: any,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ): Promise<RadarEventResponse[]> {
    const userId = req.user.sub ?? req.user.id;
    return this.eventRepo.findRecentForUser(
      userId,
      limit ? parseInt(limit, 10) : 50,
      cursor,
    );
  }

  @Get('events/stats')
  async getEventStats(@Req() req: any): Promise<RadarEventStatsResponse> {
    const userId = req.user.sub ?? req.user.id;
    return this.eventRepo.getStats(userId);
  }

  // -- Trend Data ------------------------------------------------------------

  @Get('trends/:itemId')
  async getTrends(
    @Param('itemId') itemId: string,
    @Query('hours') hours: string | undefined,
    @Req() req: any,
  ): Promise<RadarTrendDataPoint[]> {
    const userId = req.user.sub ?? req.user.id;
    return this.eventRepo.getTrends(
      userId,
      itemId,
      hours ? parseInt(hours, 10) : 24,
    );
  }
}
