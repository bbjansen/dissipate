import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { StatsRepository } from './stats.repository';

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
  getLlmSummary(@Query('period') period = '24h') {
    return this.repo.getLlmSummary(period);
  }

  @Get('llm/timeseries')
  getLlmTimeseries(@Query('period') period = '24h') {
    return this.repo.getLlmTimeseries(period);
  }

  @Get('llm/by-model')
  getLlmByModel(@Query('period') period = '24h') {
    return this.repo.getLlmByModel(period);
  }

  @Get('llm/by-tier')
  getLlmByTier(@Query('period') period = '24h') {
    return this.repo.getLlmByTier(period);
  }
}
