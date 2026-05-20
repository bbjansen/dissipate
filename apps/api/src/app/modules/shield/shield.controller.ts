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
import { ShieldAuditRepository } from './shield-audit.repository';
import { RequestGraphSyncDto } from './dto/request-graph-sync.dto';
import { GraphSyncResultPayloadDto } from './dto/graph-sync-result.dto';
import { BatchShieldAuditDto } from './dto/shield-audit.dto';
import type { AccountScoresResponse } from './dto/shield-audit.dto';
import type {
  GraphSummaryResponse,
  FlaggedAccountsEnvelope,
  GraphSyncStatusResponse,
} from './dto/graph-summary.dto';
import { InteractionReportDto } from './dto/interaction-report.dto';

@Controller('v1/shield')
export class ShieldController {
  constructor(
    private readonly dispatcher: GraphSyncDispatcher,
    private readonly ingestion: GraphSyncIngestion,
    private readonly graphRepo: GraphRepository,
    private readonly auditRepo: ShieldAuditRepository,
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
   * Returns { accounts: FlaggedAccount[] } matching the extension's expected format.
   */
  @Get('flagged-accounts')
  async getFlaggedAccounts(
    @Req() req: any,
  ): Promise<FlaggedAccountsEnvelope> {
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

  /**
   * POST /v1/shield/interactions
   * Report an interaction the extension user had with a flagged account.
   * Upserts into user_graph with relationship='interaction' and source='extension'.
   */
  @Post('interactions')
  @HttpCode(HttpStatus.ACCEPTED)
  async reportInteraction(
    @Body() dto: InteractionReportDto,
    @Req() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user.sub ?? req.user.id;
    await this.graphRepo.upsertInteraction(
      userId,
      dto.platform,
      dto.target_author_id_hash,
      dto.interaction_type,
      dto.observed_at,
    );
    return { message: 'Interaction recorded' };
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

  /**
   * GET /v1/shield/account-scores?since=ISO8601&cursor=xxx
   * Pull enriched account scores since the given timestamp.
   * Requires JWT auth and tier 2+.
   */
  @Get('account-scores')
  async getAccountScores(
    @Req() req: any,
  ): Promise<AccountScoresResponse> {
    const since = (req.query.since as string) ?? new Date(0).toISOString();
    const cursor = (req.query.cursor as string) ?? null;
    return this.auditRepo.getScoresSince(since, cursor);
  }

  /**
   * POST /v1/shield/audit
   * Batch upload pseudonymized audit events from the extension.
   * Requires JWT auth and tier 2+.
   */
  @Post('audit')
  @HttpCode(HttpStatus.CREATED)
  async submitAuditEvents(
    @Body() dto: BatchShieldAuditDto,
    @Req() req: any,
  ): Promise<{ inserted: number }> {
    const userId = req.user.sub ?? req.user.id;
    const inserted = await this.auditRepo.insertAuditEvents(userId, dto.events);
    return { inserted };
  }
}
