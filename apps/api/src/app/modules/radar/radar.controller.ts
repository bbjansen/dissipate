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
} from '@nestjs/common';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { RadarScanRepository } from './radar-scan.repository';
import { RadarScanner } from './radar-scanner';
import { RadarNetworkReadModel } from './radar-network.read-model';
import { CreateWatchlistItemDto } from './dto/create-watchlist-item.dto';
import { UpdateWatchlistItemDto } from './dto/update-watchlist-item.dto';
import { RadarEventsQueryDto } from './dto/radar-events-query.dto';
import { RadarTrendsQueryDto } from './dto/radar-trends-query.dto';
import { RadarScansQueryDto } from './dto/radar-scans-query.dto';
import type { WatchlistItemResponse } from './dto/watchlist-item.dto';
import type {
  RadarEventResponse,
  RadarEventStatsResponse,
  RadarTrendDataPoint,
} from './dto/radar-event.dto';
import type {
  FlaggedAccountListResponse,
  RadarNetworkStateResponse,
  RadarScanReportEntryResponse,
  RadarScanStatusResponse,
} from './dto/radar-scan.dto';
import type { CursorPaginatedResponse } from '@dissipate/common/database/pagination.dto';

/** The authenticated request as populated by the unified auth guard. */
interface RadarRequest {
  user: { sub?: string; id?: string };
}

@Controller('v1/radar')
export class RadarController {
  // eslint-disable-next-line max-params -- NestJS DI: one collaborator per Radar concern (watchlists, events, scan repo, scanner, network read model).
  constructor(
    private readonly watchlistRepo: RadarWatchlistRepository,
    private readonly eventRepo: RadarEventRepository,
    private readonly scanRepo: RadarScanRepository,
    private readonly scanner: RadarScanner,
    private readonly networkReadModel: RadarNetworkReadModel
  ) {}

  private userIdOf(req: RadarRequest): string {
    return req.user?.sub ?? req.user?.id ?? '';
  }

  // -- Watchlist CRUD --------------------------------------------------------

  @Get('watchlists')
  async listWatchlists(@Req() req: RadarRequest): Promise<WatchlistItemResponse[]> {
    const userId = this.userIdOf(req);
    return this.watchlistRepo.findAllForUser(userId);
  }

  @Post('watchlists')
  @HttpCode(HttpStatus.CREATED)
  async createWatchlistItem(
    @Body() dto: CreateWatchlistItemDto,
    @Req() req: RadarRequest
  ): Promise<WatchlistItemResponse> {
    const userId = this.userIdOf(req);
    return this.watchlistRepo.create(userId, dto);
  }

  @Put('watchlists/:id')
  async updateWatchlistItem(
    @Param('id') id: string,
    @Body() dto: UpdateWatchlistItemDto,
    @Req() req: RadarRequest
  ): Promise<WatchlistItemResponse | null> {
    const userId = this.userIdOf(req);
    return this.watchlistRepo.update(userId, id, dto);
  }

  @Delete('watchlists/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWatchlistItem(@Param('id') id: string, @Req() req: RadarRequest): Promise<void> {
    const userId = this.userIdOf(req);
    await this.watchlistRepo.delete(userId, id);
  }

  // -- Radar Events ----------------------------------------------------------

  @Get('events')
  async listEvents(
    @Req() req: RadarRequest,
    @Query() query: RadarEventsQueryDto
  ): Promise<CursorPaginatedResponse<RadarEventResponse>> {
    const userId = this.userIdOf(req);
    return this.eventRepo.findRecentForUser(userId, query.limit ?? 50, query.cursor);
  }

  @Get('events/stats')
  async getEventStats(@Req() req: RadarRequest): Promise<RadarEventStatsResponse> {
    const userId = this.userIdOf(req);
    return this.eventRepo.getStats(userId);
  }

  // -- Trend Data ------------------------------------------------------------

  @Get('trends/:itemId')
  async getTrends(
    @Param('itemId') itemId: string,
    @Query() query: RadarTrendsQueryDto,
    @Req() req: RadarRequest
  ): Promise<RadarTrendDataPoint[]> {
    const userId = this.userIdOf(req);
    return this.eventRepo.getTrends(userId, itemId, query.hours ?? 24);
  }

  // -- Scanning --------------------------------------------------------------

  @Get('scans/current')
  async getCurrentScan(@Req() req: RadarRequest): Promise<RadarScanStatusResponse> {
    const userId = this.userIdOf(req);
    const scan = await this.scanRepo.findLatestForUser(userId);
    if (!scan) {
      return {
        status: 'idle',
        requested_at: null,
        completed_at: null,
        accounts_discovered: null,
        flagged_accounts: null,
      };
    }
    return {
      status: scan.status as RadarScanStatusResponse['status'],
      requested_at: scan.requested_at.toISOString(),
      completed_at: scan.completed_at ? scan.completed_at.toISOString() : null,
      accounts_discovered: scan.accounts_scanned,
      flagged_accounts: scan.threats_found,
    };
  }

  @Get('scans')
  async getScanReport(
    @Req() req: RadarRequest,
    @Query() query: RadarScansQueryDto
  ): Promise<RadarScanReportEntryResponse[]> {
    const userId = this.userIdOf(req);
    return this.scanRepo.findHistoryForUser(userId, query.limit ?? 50);
  }

  @Post('scans')
  @HttpCode(HttpStatus.ACCEPTED)
  async requestScan(@Req() req: RadarRequest): Promise<RadarScanStatusResponse> {
    const userId = this.userIdOf(req);
    const outcome = await this.scanner.run(userId);
    return {
      status: outcome.status,
      requested_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      accounts_discovered: outcome.accounts_scanned,
      flagged_accounts: outcome.threats_found,
    };
  }

  @Get('threats')
  async getThreats(@Req() req: RadarRequest): Promise<FlaggedAccountListResponse> {
    const userId = this.userIdOf(req);
    const accounts = await this.scanRepo.findPersonalThreats(userId);
    return { accounts };
  }

  @Get('threats/global')
  async getGlobalThreats(): Promise<FlaggedAccountListResponse> {
    // PRIVACY: aggregated across all users by account, ranked by distinct
    // flag count + public scores. No per-user identity is exposed — see
    // RadarScanRepository.findGlobalThreats. Still JWT-gated (not @Public) so
    // only authenticated users can read the global threat feed.
    const accounts = await this.scanRepo.findGlobalThreats(100);
    return { accounts };
  }

  @Get('network')
  async getNetwork(@Req() req: RadarRequest): Promise<RadarNetworkStateResponse> {
    const userId = this.userIdOf(req);
    return this.networkReadModel.getNetworkState(userId);
  }
}
