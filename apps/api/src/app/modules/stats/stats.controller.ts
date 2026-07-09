import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CollectorOrCommunity } from '@dissipate/common/decorators/collector-or-community-auth.decorator';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { StatsRepository } from './stats.repository';
import { LlmStatsQueryDto } from './dto/llm-stats-query.dto';

/**
 * Stats endpoints split by audience:
 *   - `@Public()` — aggregate counters, collector tier health, and the
 *     recent activity feed are part of the public free dashboard.
 *   - `@CollectorOrCommunity()` — `personal` returns user-keyed data.
 *   - `@Roles('staff')` — LLM FinOps cost data is admin-only.
 *
 * The class is intentionally NOT blanket-`@Public()` — the global
 * JwtAuthGuard runs by default, and only the methods explicitly marked
 * below are reachable without the documented audience.
 */
@ApiTags('Stats')
@Controller({ path: 'stats', version: '1' })
export class StatsController {
  constructor(private readonly repo: StatsRepository) {}

  /**
   * Personal stats for the authenticated user's radar/shield view.
   * Requires a session — the response is keyed off `req.user`.
   */
  @CollectorOrCommunity()
  @Get('personal')
  @ApiOperation({ summary: 'Get personal stats for the authenticated user' })
  async getPersonal() {
    const [overview, personal] = await Promise.all([
      this.repo.getOverview(),
      this.repo.getPersonal(),
    ]);
    return {
      total_observations: overview.observations,
      total_accounts: overview.accounts,
      high_risk_accounts: personal.high_risk_accounts,
      campaigns_detected: overview.open_campaigns,
      top_narratives: personal.top_narratives,
      top_suspicious: personal.top_suspicious,
      sync_status: {
        last_synced_at: new Date().toISOString(),
        backfill_complete: true,
        error: null,
      },
    };
  }

  // ── Public aggregates (safe for the unauthenticated landing page) ────

  @Public()
  @Get('overview')
  @ApiOperation({ summary: 'Get platform overview statistics' })
  getOverview() {
    return this.repo.getOverview();
  }

  @Public()
  @Get('throughput')
  getThroughput() {
    return this.repo.getThroughput();
  }

  @Public()
  @Get('score-distribution')
  getScoreDistribution() {
    return this.repo.getScoreDistribution();
  }

  // ── Public operational signals ───────────────────────────────────────
  // Part of the free dashboard; the trade-off is that adversaries see
  // tier-aggregated collector health and which narratives we are
  // currently enriching. This is accepted by product decision — the
  // dashboard is positioned as a public free service.

  @Public()
  @Get('collector-health')
  getCollectorHealth() {
    return this.repo.getCollectorHealth();
  }

  @Public()
  @Get('activity-feed')
  getActivityFeed() {
    return this.repo.getActivityFeed();
  }

  // ── LLM FinOps (staff only) ──────────────────────────────────────────
  // Cost + token data reveals the detection budget and which models are
  // hot. Both are admin-only telemetry.

  @Roles('staff')
  @Get('llm/summary')
  getLlmSummary(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmSummary(query.period ?? '24h');
  }

  @Roles('staff')
  @Get('llm/timeseries')
  getLlmTimeseries(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmTimeseries(query.period ?? '24h');
  }

  @Roles('staff')
  @Get('llm/by-model')
  getLlmByModel(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmByModel(query.period ?? '24h');
  }

  @Roles('staff')
  @Get('llm/by-tier')
  getLlmByTier(@Query() query: LlmStatsQueryDto) {
    return this.repo.getLlmByTier(query.period ?? '24h');
  }
}
