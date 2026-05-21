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
import { CreateWatchlistItemDto } from './dto/create-watchlist-item.dto';
import { UpdateWatchlistItemDto } from './dto/update-watchlist-item.dto';
import type { WatchlistItemResponse } from './dto/watchlist-item.dto';
import type {
  RadarEventResponse,
  RadarEventStatsResponse,
  RadarTrendDataPoint,
} from './dto/radar-event.dto';
import type { CursorPaginatedResponse } from '../../../../../../libs/common/database/pagination.dto';

@Controller('v1/radar')
export class RadarController {
  constructor(
    private readonly watchlistRepo: RadarWatchlistRepository,
    private readonly eventRepo: RadarEventRepository,
  ) {}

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
  ): Promise<CursorPaginatedResponse<RadarEventResponse>> {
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
