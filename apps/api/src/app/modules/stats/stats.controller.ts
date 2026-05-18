import { Controller, Get } from '@nestjs/common';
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
}
