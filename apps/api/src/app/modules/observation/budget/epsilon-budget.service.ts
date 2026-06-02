// apps/api/src/app/modules/observation/budget/epsilon-budget.service.ts
//
// Differential privacy epsilon budget service.
//
// Composition of (eps, 0)-DP mechanisms is additive: submitting two independent
// observations at epsilon_1 and epsilon_2 produces a combined privacy loss of
// at most (epsilon_1 + epsilon_2). Without a daily cap, repeated submissions
// from the same collector accumulate unbounded epsilon — the privacy guarantee
// of ADR-006 evaporates.
//
// This service enforces a per-collector, per-UTC-day epsilon ceiling. For each
// incoming observation it atomically increments the running total in
// `dp_epsilon_ledger`. The CHECK constraint encoded in the WHERE clause makes
// the increment ATOMIC AT THE ROW LEVEL: a single SQL statement either commits
// the new total (allowed) or affects zero rows (denied). This eliminates race
// conditions between concurrent requests on the same connection pool.
//
// Caps are resolved in this order:
//   1. `collectors.dp_epsilon_daily_cap` (per-collector override) if non-null
//   2. `DP_EPSILON_DAILY_CAP` (global default from config)
//
// On denial the caller receives the seconds remaining until 00:00 UTC the next
// day, which is what `Retry-After` should report on a 429.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';

export interface BudgetSpendResult {
  /** True when the increment was applied (request may proceed). */
  allowed: boolean;
  /** Cumulative epsilon spent for the (collector, day) AFTER this attempt. */
  epsilonSpentAfter: number;
  /** Effective cap that was in force when the attempt was evaluated. */
  epsilonCap: number;
  /**
   * Seconds until 00:00 UTC of the next day. Populated regardless of result;
   * callers surface this in `Retry-After` on 429 responses.
   */
  retryAfterSeconds: number;
}

export interface BudgetSnapshot {
  collectorId: string;
  day: string;
  epsilonSpent: number;
  epsilonCap: number;
  epsilonRemaining: number;
}

const SECONDS_IN_DAY = 86_400;

@Injectable()
export class EpsilonBudgetService {
  private readonly logger = new Logger(EpsilonBudgetService.name);
  private readonly globalCap: number;

  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    config: ConfigService,
  ) {
    // ConfigModule values come back as strings when read from process.env
    // unless the Zod validator coerced them. Accept either form.
    const raw = config.get<number | string>('DP_EPSILON_DAILY_CAP');
    const cap = typeof raw === 'string' ? Number.parseFloat(raw) : raw;
    if (cap == null || !Number.isFinite(cap) || cap <= 0) {
      throw new Error(
        `DP_EPSILON_DAILY_CAP must be a positive finite number (got ${JSON.stringify(raw)})`,
      );
    }
    this.globalCap = cap;
  }

  /**
   * Atomically attempt to spend `epsilon` from the (collector, today) budget.
   *
   * The implementation issues a single `INSERT ... ON CONFLICT ... DO UPDATE
   * ... WHERE epsilon_spent + EXCLUDED.epsilon_spent <= cap` and returns the
   * row if the constraint held. Zero affected rows means the cap would be
   * exceeded — the caller MUST reject the observation.
   */
  async spend(collectorId: string, epsilon: number): Promise<BudgetSpendResult> {
    if (!Number.isFinite(epsilon) || epsilon <= 0) {
      throw new Error(`epsilon must be a positive finite number (got ${epsilon})`);
    }

    const now = new Date();
    const today = isoUtcDate(now);
    const retryAfterSeconds = secondsUntilNextUtcMidnight(now);

    // Resolve the effective cap: per-collector override OR global.
    // We pass both into the SQL statement; the COALESCE picks the override
    // when present, otherwise the global default.
    const effectiveCapSql = sql<string>`COALESCE(
        (SELECT dp_epsilon_daily_cap FROM collectors
         WHERE collector_id = ${collectorId}::uuid),
        ${this.globalCap}::numeric
      )`;

    // Single atomic statement:
    //   - first writer for the day inserts with epsilon_spent = epsilon,
    //     guarded by epsilon <= cap
    //   - subsequent writers UPDATE only if the post-add total still fits
    // The RETURNING clause yields a row iff the write succeeded.
    const result = await this.db.execute<{ epsilon_spent: string; epsilon_cap: string }>(sql`
      WITH cap AS (
        SELECT ${effectiveCapSql}::numeric AS effective_cap
      )
      INSERT INTO dp_epsilon_ledger (collector_id, day, epsilon_spent, epsilon_cap, created_at, updated_at)
      SELECT ${collectorId}::uuid, ${today}::date, ${epsilon}::numeric, cap.effective_cap, now(), now()
      FROM cap
      WHERE ${epsilon}::numeric <= cap.effective_cap
      ON CONFLICT (collector_id, day) DO UPDATE
        SET epsilon_spent = dp_epsilon_ledger.epsilon_spent + EXCLUDED.epsilon_spent,
            updated_at   = now()
        WHERE dp_epsilon_ledger.epsilon_spent + EXCLUDED.epsilon_spent
              <= COALESCE(dp_epsilon_ledger.epsilon_cap, EXCLUDED.epsilon_cap)
      RETURNING epsilon_spent::text, COALESCE(epsilon_cap, ${this.globalCap}::numeric)::text AS epsilon_cap
    `);

    const rows = (result as unknown as { rows: Array<{ epsilon_spent: string; epsilon_cap: string }> }).rows;
    if (!rows || rows.length === 0) {
      // Cap would be exceeded — read the snapshot so callers can report state.
      const snapshot = await this.getSnapshot(collectorId, today);
      return {
        allowed: false,
        epsilonSpentAfter: snapshot.epsilonSpent,
        epsilonCap: snapshot.epsilonCap,
        retryAfterSeconds,
      };
    }

    return {
      allowed: true,
      epsilonSpentAfter: Number(rows[0]!.epsilon_spent),
      epsilonCap: Number(rows[0]!.epsilon_cap),
      retryAfterSeconds,
    };
  }

  /**
   * Read the current budget snapshot for an account (today by default).
   * Does NOT mutate state — used by the admin inspection endpoint.
   */
  async getSnapshot(collectorId: string, isoDay?: string): Promise<BudgetSnapshot> {
    const now = new Date();
    const day = isoDay ?? isoUtcDate(now);

    const result = await this.db.execute<{
      epsilon_spent: string | null;
      effective_cap: string;
    }>(sql`
      WITH cap AS (
        SELECT COALESCE(
          (SELECT dp_epsilon_daily_cap FROM collectors WHERE collector_id = ${collectorId}::uuid),
          ${this.globalCap}::numeric
        ) AS effective_cap
      ),
      ledger AS (
        SELECT epsilon_spent FROM dp_epsilon_ledger
        WHERE collector_id = ${collectorId}::uuid AND day = ${day}::date
      )
      SELECT COALESCE((SELECT epsilon_spent FROM ledger), 0)::text AS epsilon_spent,
             (SELECT effective_cap FROM cap)::text AS effective_cap
    `);
    const rows = (result as unknown as { rows: Array<{ epsilon_spent: string | null; effective_cap: string }> }).rows;
    const row = rows?.[0];
    const spent = row?.epsilon_spent != null ? Number(row.epsilon_spent) : 0;
    const cap = row?.effective_cap != null ? Number(row.effective_cap) : this.globalCap;

    return {
      collectorId,
      day,
      epsilonSpent: spent,
      epsilonCap: cap,
      epsilonRemaining: Math.max(0, cap - spent),
    };
  }
}

/** Format a Date as YYYY-MM-DD in UTC. */
function isoUtcDate(d: Date): string {
  // Date.toISOString() returns YYYY-MM-DDThh:mm:ss.sssZ — slice the date.
  return d.toISOString().slice(0, 10);
}

/** Seconds remaining until 00:00 UTC of the next day. Strictly positive. */
function secondsUntilNextUtcMidnight(now: Date): number {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0, 0, 0, 0,
  );
  const seconds = Math.ceil((nextMidnight - now.getTime()) / 1000);
  return seconds > 0 ? seconds : SECONDS_IN_DAY;
}
