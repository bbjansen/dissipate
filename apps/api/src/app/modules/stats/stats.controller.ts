import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { StatsRepository } from './stats.repository';
import { LlmStatsQueryDto } from './dto/llm-stats-query.dto';

/**
 * Platform statistics are part of the public free dashboard. JwtAuthGuard
 * + RolesGuard run as APP_GUARD globally; @Public() opts the read
 * endpoints out of the auth check.
 */
@Public()
@ApiTags('Stats')
@Controller({ path: 'stats', version: '1' })
export class StatsController {
  constructor(private readonly repo: StatsRepository) {}

  /**
   * GET /v1/stats/personal
   * Personal stats for the authenticated user's radar/shield view.
   * Returns global stats (personal scoping TBD when per-user collectors are implemented).
   */
  @Get('personal')
  @ApiOperation({ summary: 'Get personal stats for the authenticated user' })
  async getPersonal() {
    const overview = await this.repo.getOverview();
    return {
      total_observations: overview.observations,
      total_accounts: overview.accounts,
      high_risk_accounts: 0,
      campaigns_detected: overview.open_campaigns,
      top_narratives: [],
      top_suspicious: [],
      sync_status: {
        last_synced_at: new Date().toISOString(),
        backfill_complete: true,
        error: null,
      },
    };
  }

  @Get('overview')
  @ApiOperation({ summary: 'Get platform overview statistics' })
  getOverview() {
    return this.repo.getOverview();
  }

  @Get('throughput')
  getThroughput() {
    return this.repo.getThroughput();
  }

  @Get('score-distribution')
  getScoreDistribution() {
    return this.repo.getScoreDistribution();
  }

  @Get('collector-health')
  getCollectorHealth() {
    return this.repo.getCollectorHealth();
  }

  @Get('activity-feed')
  getActivityFeed() {
    return this.repo.getActivityFeed();
  }

  // ---------------------------------------------------------------------------
  // LLM FinOps
  // ---------------------------------------------------------------------------

  @Get('llm/summary')
  getLlmSummary(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmSummary(query.period ?? '24h');
  }

  @Get('llm/timeseries')
  getLlmTimeseries(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmTimeseries(query.period ?? '24h');
  }

  @Get('llm/by-model')
  getLlmByModel(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmByModel(query.period ?? '24h');
  }

  @Get('llm/by-tier')
  getLlmByTier(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmByTier(query.period ?? '24h');
  }
}
