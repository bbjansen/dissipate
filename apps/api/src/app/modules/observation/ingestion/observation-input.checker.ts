import { Injectable } from '@nestjs/common';
import { ObservationDedupChecker } from '../dedup/observation-dedup.checker.js';
import { ObservationValidator } from '../validators/observation.validator.js';
import { EpsilonBudgetService } from '../budget/epsilon-budget.service.js';
import { EpsilonBudgetExhaustedException } from '../budget/epsilon-budget-exhausted.exception.js';
import { IngestionMetrics } from '../metrics/ingestion.metrics.js';
import type { ObservationItemDto } from '../dto/request/observation-item.dto';

export interface InputCheckPass {
  outcome: 'pass';
  contentHash: string;
  isDuplicate: boolean;
}

export interface InputCheckRejection {
  outcome: 'rejected';
  rejection_code: string | null;
}

export type InputCheckResult = InputCheckPass | InputCheckRejection;

export interface CheckContext {
  collectorId: string;
}

/**
 * Facade that runs the three pre-write gates before an observation
 * touches any SQL writer:
 *   1. {@link ObservationValidator} — DTO + schema validation
 *   2. {@link EpsilonBudgetService} — atomic DP budget spend; rejects
 *      with `EpsilonBudgetExhaustedException` on budget overrun
 *   3. {@link ObservationDedupChecker} — Redis + DB dedup check that
 *      returns `(isDuplicate, contentHash)` so the writer can short-
 *      circuit to an UPDATE.
 *
 * Facade-exemption per NESTJS-STANDARDS-FULL §DI Rule 3 (per spec §3.3
 * note: collapses validator + dedup + budget + metrics behind one
 * checker so the orchestrator stays inside the 3-business-dep cap).
 */
@Injectable()
export class ObservationInputChecker {
  // eslint-disable-next-line max-params -- facade aggregating four input gates; exempt per spec §3.3.
  constructor(
    private readonly validator: ObservationValidator,
    private readonly dedupChecker: ObservationDedupChecker,
    private readonly epsilonBudget: EpsilonBudgetService,
    private readonly metrics: IngestionMetrics
  ) {}

  async check(item: ObservationItemDto, ctx: CheckContext): Promise<InputCheckResult> {
    const validation = this.validator.validate(item);
    if (!validation.valid) {
      return { outcome: 'rejected', rejection_code: validation.rejection_code ?? null };
    }

    const spend = await this.epsilonBudget.spend(ctx.collectorId, item.dp_epsilon);
    if (!spend.allowed) {
      this.metrics.incObservationsRejected('budget_exhausted');
      throw new EpsilonBudgetExhaustedException({
        collectorId: ctx.collectorId,
        epsilonRequested: item.dp_epsilon,
        epsilonSpent: spend.epsilonSpentAfter,
        epsilonCap: spend.epsilonCap,
        retryAfterSeconds: spend.retryAfterSeconds,
      });
    }

    const { isDuplicate, contentHash } = await this.dedupChecker.check(
      item.platform,
      item.platform_author_id,
      item.platform_post_id
    );

    return { outcome: 'pass', isDuplicate, contentHash };
  }
}
