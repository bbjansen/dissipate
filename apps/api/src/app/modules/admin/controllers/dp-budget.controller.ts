// apps/api/src/app/modules/admin/controllers/dp-budget.controller.ts
//
// Admin endpoint for inspecting per-collector DP epsilon budget state.
// Gated by JWT auth + role=staff (the closest existing role to "admin" in the
// current role taxonomy; see libs/common/decorators/roles.decorator.ts).
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../../../libs/common/decorators/roles.decorator';
import { EpsilonBudgetService, BudgetSnapshot } from '../../observation/budget/epsilon-budget.service';
import { IngestionMetrics } from '../../observation/metrics/ingestion.metrics';

@Controller('v1/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('staff')
export class DpBudgetController {
  constructor(
    private readonly epsilonBudget: EpsilonBudgetService,
    private readonly metrics: IngestionMetrics,
  ) {}

  /**
   * Snapshot of a collector's DP epsilon budget. The default `day` is today
   * (UTC). Callers MAY pass an ISO date in the query string to inspect a
   * historical day.
   */
  @Get('dp-budget/:collectorId')
  async getBudget(
    @Param('collectorId') collectorId: string,
    @Query('day') day?: string,
  ): Promise<BudgetSnapshot> {
    const isoDay = day != null && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined;
    return this.epsilonBudget.getSnapshot(collectorId, isoDay);
  }

  /** Prometheus-style scrape endpoint for in-process counters. */
  @Get('metrics/ingestion')
  getMetrics(): { counters: Array<{ name: string; labels: Record<string, string>; value: number }> } {
    return { counters: this.metrics.getSnapshot() };
  }
}
