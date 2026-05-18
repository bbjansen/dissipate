import { Controller, Get } from '@nestjs/common';
import { StatsRepository } from './stats.repository';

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
}
