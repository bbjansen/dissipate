// apps/api/src/app/modules/observation/budget/epsilon-budget-exhausted.exception.ts
import { HttpException, HttpStatus } from '@nestjs/common';

export interface EpsilonBudgetExhaustedDetails {
  collectorId: string;
  epsilonRequested: number;
  epsilonSpent: number;
  epsilonCap: number;
  retryAfterSeconds: number;
}

/**
 * HTTP 429 thrown when accepting an observation would push a collector's
 * cumulative DP epsilon above the per-day budget cap.
 *
 * The response includes `Retry-After` (seconds until the next UTC day) — set
 * by the controller / exception filter from `details.retryAfterSeconds`.
 */
export class EpsilonBudgetExhaustedException extends HttpException {
  constructor(public readonly details: EpsilonBudgetExhaustedDetails) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'Too Many Requests',
        message: 'Differential privacy epsilon budget exhausted for the current UTC day',
        code: 'DP_EPSILON_BUDGET_EXHAUSTED',
        details: {
          epsilon_requested: details.epsilonRequested,
          epsilon_spent: details.epsilonSpent,
          epsilon_cap: details.epsilonCap,
          retry_after_seconds: details.retryAfterSeconds,
        },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
