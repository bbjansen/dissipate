import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  Headers,
  UseGuards,
} from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { ApiKeyGuard } from '../collector-auth/guards/api-key.guard';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import { GraphSyncIngestion } from './graph-sync.ingestion';
import { GraphRepository } from './graph.repository';
import { RequestGraphSyncDto } from './dto/request-graph-sync.dto';
import { GraphSyncResultPayloadDto } from './dto/graph-sync-result.dto';
import type {
  GraphSummaryResponse,
  FlaggedAccountResponse,
  GraphSyncStatusResponse,
} from './dto/graph-summary.dto';

@Controller('v1/shield')
export class ShieldController {
  constructor(
    private readonly dispatcher: GraphSyncDispatcher,
    private readonly ingestion: GraphSyncIngestion,
    private readonly graphRepo: GraphRepository,
  ) {}

  /**
   * POST /v1/shield/graph-sync
   * Request a graph crawl for the authenticated user.
   * Requires JWT auth and tier 2+.
   */
  @Post('graph-sync')
  @HttpCode(HttpStatus.ACCEPTED)
  async requestGraphSync(
    @Body() dto: RequestGraphSyncDto,
    @Req() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user.sub ?? req.user.id;
    const handle = dto.handle ?? req.user.x_handle;
    const tier = req.user.collector_tier ?? 0;

    if (!handle) {
      return { message: 'No X handle available for graph sync' };
    }

    await this.dispatcher.requestSync(userId, handle, tier);
    return { message: 'Graph sync queued' };
  }

  /**
   * GET /v1/shield/graph-sync/status
   * Check the current sync status for the authenticated user.
   */
  @Get('graph-sync/status')
  async getGraphSyncStatus(
    @Req() req: any,
  ): Promise<GraphSyncStatusResponse> {
    const userId = req.user.sub ?? req.user.id;
    return this.dispatcher.getSyncStatus(userId);
  }

  /**
   * GET /v1/shield/graph
   * Get the authenticated user's social graph summary.
   */
  @Get('graph')
  async getGraphSummary(
    @Req() req: any,
  ): Promise<GraphSummaryResponse> {
    const userId = req.user.sub ?? req.user.id;
    const summary = await this.graphRepo.getGraphSummary(userId);
    const status = await this.dispatcher.getSyncStatus(userId);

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
   * GET /v1/shield/flagged-accounts
   * Get flagged accounts in the user's graph (for extension cache sync).
   */
  @Get('flagged-accounts')
  async getFlaggedAccounts(
    @Req() req: any,
  ): Promise<FlaggedAccountResponse[]> {
    const userId = req.user.sub ?? req.user.id;
    const flagged = await this.graphRepo.getFlaggedAccounts(userId);

    return flagged.map((f) => ({
      target_author_id: f.target_author_id,
      screen_name: f.screen_name,
      relationship: f.relationship,
      automation_score: f.automation_score,
      coordination_score: f.coordination_score,
      discovered_at: f.discovered_at.toISOString(),
    }));
  }

  /**
   * POST /v1/shield/graph-sync/results
   * Internal endpoint: receives crawl results from the data collector.
   * Authenticated via X-API-Key (collector hash), not JWT.
   */
  @Public()
  @UseGuards(ApiKeyGuard)
  @Post('graph-sync/results')
  @HttpCode(HttpStatus.CREATED)
  async ingestGraphSyncResults(
    @Body() dto: GraphSyncResultPayloadDto,
    @Headers('x-api-key') _apiKey: string,
  ): Promise<{ inserted: number; flagged: number }> {
    return this.ingestion.ingest(dto);
  }
}
