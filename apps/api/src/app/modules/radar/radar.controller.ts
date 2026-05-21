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
  DefaultValuePipe,
  ParseIntPipe,
  ParseFloatPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { GraphRepository } from './graph.repository';
import { ScanDispatcher } from './scan.dispatcher';
import { ScanIngestion } from './scan.ingestion';
import { NetworkRepository } from '../network/network.repository';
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
  ScanStatusResponse,
  ThreatsEnvelope,
  ExtensionFlaggedAccount,
  NetworkSummaryResponse,
} from './dto/scan-summary.dto';
import type { ScanState } from './scan.dispatcher';

@ApiTags('Radar')
@ApiBearerAuth()
@Controller('v1/radar')
export class RadarController {
  constructor(
    private readonly watchlistRepo: RadarWatchlistRepository,
    private readonly eventRepo: RadarEventRepository,
    private readonly graphRepo: GraphRepository,
    private readonly scanDispatcher: ScanDispatcher,
    private readonly scanIngestion: ScanIngestion,
    private readonly networkRepo: NetworkRepository,
  ) {}

  // -- Watchlist CRUD --------------------------------------------------------

  @Get('watchlists')
  @ApiOperation({ summary: 'List watchlist items for the authenticated user' })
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

  // -- Scans -----------------------------------------------------------------

  @Post('scans')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Request a network scan for the authenticated user' })
  async requestScan(
    @Body() dto: RequestScanDto,
    @Req() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user.sub ?? req.user.id;
    const handle = dto.handle ?? req.user.x_handle ?? req.user.username ?? '';
    const tier = req.user.tier ?? 1;
    await this.scanDispatcher.requestScan(userId, handle, tier);
    return { message: 'Scan queued' };
  }

  @Get('scans/status')
  async getScanStatus(@Req() req: any): Promise<ScanStatusResponse> {
    const userId = req.user.sub ?? req.user.id;
    const state: ScanState = await this.scanDispatcher.getScanStatus(userId);
    return {
      status: state.status,
      requested_at: state.requested_at,
      completed_at: state.completed_at,
      accounts_discovered: state.accounts_discovered,
      flagged_accounts: state.flagged_accounts,
    };
  }

  @Post('scan/results')
  @HttpCode(HttpStatus.OK)
  async ingestScanResults(
    @Body() dto: ScanResultPayloadDto,
  ): Promise<{ inserted: number; flagged: number }> {
    return this.scanIngestion.ingest(dto);
  }

  // -- Threats ---------------------------------------------------------------

  @Get('threats')
  @ApiOperation({ summary: 'Get flagged threat accounts for the authenticated user' })
  async getThreats(
    @Req() req: any,
    @Query('limit', new DefaultValuePipe(500), ParseIntPipe) limit: number,
  ): Promise<ThreatsEnvelope> {
    const userId = req.user.sub ?? req.user.id;
    const flagged = await this.graphRepo.getFlaggedAccounts(userId);
    const accounts: ExtensionFlaggedAccount[] = flagged
      .slice(0, limit)
      .map((f) => {
        const autoScore = f.automation_score ?? 0;
        const coordScore = f.coordination_score ?? 0;
        const maxScore = Math.max(autoScore, coordScore);
        const severity: ExtensionFlaggedAccount['severity'] =
          maxScore >= 0.95
            ? 'critical'
            : maxScore >= 0.8
              ? 'high'
              : maxScore >= 0.6
                ? 'medium'
                : 'low';
        return {
          handle: f.screen_name ?? f.target_author_id,
          severity,
          automation_score: autoScore,
          coordination_score: coordScore,
          campaign_ids: f.campaign_ids,
          flagged_at: f.discovered_at.toISOString(),
          reason_summary: `automation: ${(autoScore * 100).toFixed(0)}%, coordination: ${(coordScore * 100).toFixed(0)}%`,
        };
      });
    return { accounts };
  }

  @Public()
  @Get('threats/global')
  async getGlobalThreats(
    @Query('limit', new DefaultValuePipe(200), ParseIntPipe) limit: number,
  ): Promise<ThreatsEnvelope> {
    const capped = Math.min(limit, 1000);
    const flagged = await this.graphRepo.getGlobalThreats(capped);
    const accounts: ExtensionFlaggedAccount[] = flagged.map((f) => {
      const autoScore = f.automation_score ?? 0;
      const coordScore = f.coordination_score ?? 0;
      const maxScore = Math.max(autoScore, coordScore);
      const severity: ExtensionFlaggedAccount['severity'] =
        maxScore >= 0.95
          ? 'critical'
          : maxScore >= 0.8
            ? 'high'
            : maxScore >= 0.6
              ? 'medium'
              : 'low';
      return {
        handle: f.screen_name ?? f.target_author_id,
        severity,
        automation_score: autoScore,
        coordination_score: coordScore,
        campaign_ids: f.campaign_ids,
        flagged_at: f.discovered_at.toISOString(),
        reason_summary: `automation: ${(autoScore * 100).toFixed(0)}%, coordination: ${(coordScore * 100).toFixed(0)}%`,
      };
    });
    return { accounts };
  }

  // -- Network ---------------------------------------------------------------

  @Get('network/summary')
  async getNetworkSummary(@Req() req: any): Promise<NetworkSummaryResponse> {
    const userId = req.user.sub ?? req.user.id;
    const [summary, scanState, coverage] = await Promise.all([
      this.graphRepo.getGraphSummary(userId),
      this.scanDispatcher.getScanStatus(userId),
      this.graphRepo.getScanCoverage(userId),
    ]);
    return {
      user_id: userId,
      followers_count: summary.followers_count,
      following_count: summary.following_count,
      flagged_count: summary.flagged_count,
      last_synced_at: scanState.completed_at,
      sync_status: scanState.status,
      total_network_size: coverage.total_network_size,
      total_followers: coverage.total_followers,
      total_following: coverage.total_following,
      scanned_count: coverage.scanned_count,
      scanned_followers: coverage.scanned_followers,
      scanned_following: coverage.scanned_following,
      scan_coverage_pct: coverage.scan_coverage_pct,
    };
  }

  @Public()
  @Get('network/graph')
  getNetworkGraph(
    @Query('min_weight', new DefaultValuePipe(0.5), ParseFloatPipe) minWeight: number,
    @Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number,
    @Query('limit', new DefaultValuePipe(500), ParseIntPipe) limit: number,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
  ) {
    return this.networkRepo.getGraph({
      min_weight: minWeight,
      hours,
      limit,
      ...(fromDate !== undefined ? { from_date: fromDate } : {}),
      ...(toDate !== undefined ? { to_date: toDate } : {}),
    });
  }
}
