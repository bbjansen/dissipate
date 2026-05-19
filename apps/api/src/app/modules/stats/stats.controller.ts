import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { StatsRepository } from './stats.repository';

@Public()
@Controller({ path: 'stats', version: '1' })
export class StatsController {
  constructor(private readonly repo: StatsRepository) {}

  @Get('overview')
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
