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
  ScanStatusResponse,
} from './dto/scan-summary.dto';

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

  // -- Network & Threats -----------------------------------------------------

  /**
   * GET /v1/radar/network
   * Get the authenticated user's social graph summary + health score.
   */
  @Get('network')
  async getNetworkSummary(
    @Req() req: any,
  ): Promise<NetworkSummaryResponse> {
    const userId = req.user.sub ?? req.user.id;
    const summary = await this.graphRepo.getGraphSummary(userId);
    const status = await this.dispatcher.getScanStatus(userId);

    return {
      user_id: userId,
      followers_count: summary.followers_count,
      following_count: summary.following_count,
      flagged_count: summary.flagged_count,
      last_synced_at: status.completed_at,
      sync_status: status.status,
    };
  }

  /**
   * GET /v1/radar/threats
   * Get flagged accounts in the user's graph (quarantine list).
   * Returns { accounts: FlaggedAccount[] } matching the extension's expected format.
   */
  @Get('threats')
  async getThreats(
    @Req() req: any,
  ): Promise<ThreatsEnvelope> {
    const userId = req.user.sub ?? req.user.id;
    const flagged = await this.graphRepo.getFlaggedAccounts(userId);

    return {
      accounts: flagged.map((f) => {
        const autoScore = f.automation_score ?? 0;
        const coordScore = f.coordination_score ?? 0;
        const maxScore = Math.max(autoScore, coordScore);
        const severity =
          maxScore >= 0.95 ? 'critical' as const :
          maxScore >= 0.8  ? 'high' as const :
          maxScore >= 0.6  ? 'medium' as const :
                             'low' as const;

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
      }),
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
