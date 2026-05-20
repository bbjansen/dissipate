import pg from "pg";
import { logger } from "../index.js";

const { Pool } = pg;

interface CallLogEntry {
  tier: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  success: boolean;
  errorMessage?: string;
  observationId?: string;
}

let pool: pg.Pool | null = null;
let tableVerified = false;

export function initCallLogger(databaseUrl: string | undefined): void {
  if (!databaseUrl) {
    logger.info("DATABASE_URL not set — call logging disabled");
    return;
  }

  pool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on("error", (err) => {
    logger.error({ err }, "Unexpected database pool error");
  });

  logger.info("Call logger initialized");
}

async function ensureTable(): Promise<void> {
  if (tableVerified || !pool) return;

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS llm_calls (
        id BIGSERIAL PRIMARY KEY,
        tier TEXT NOT NULL,
        model TEXT NOT NULL,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        latency_ms INTEGER NOT NULL DEFAULT 0,
        success BOOLEAN NOT NULL DEFAULT true,
        error_message TEXT,
        observation_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    tableVerified = true;
  } catch (err) {
    logger.warn({ err }, "Failed to ensure llm_calls table exists");
  }
}

export function logCall(entry: CallLogEntry): void {
  if (!pool) return;

  // Fire-and-forget — intentionally not awaited
  void (async () => {
    try {
      await ensureTable();

      await pool!.query(
        `INSERT INTO llm_calls (tier, model, input_tokens, output_tokens, latency_ms, success, error_message, observation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          entry.tier,
          entry.model,
          entry.inputTokens,
          entry.outputTokens,
          entry.latencyMs,
          entry.success,
          entry.errorMessage ?? null,
          entry.observationId ?? null,
        ]
      );
    } catch (err) {
      logger.warn({ err }, "Failed to log LLM call");
    }
  })();
}

export async function shutdownCallLogger(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
