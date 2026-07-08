import pg from 'pg';
import { logger } from '../index.js';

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
  /** Optional upstream provider name; derived from the model when absent. */
  provider?: string;
}

let pool: pg.Pool | null = null;

export function initCallLogger(databaseUrl: string | undefined): void {
  if (!databaseUrl) {
    logger.info('DATABASE_URL not set — call logging disabled');
    return;
  }

  pool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on('error', (err) => {
    logger.error({ err }, 'Unexpected database pool error');
  });

  logger.info('Call logger initialized');
}

// The `llm_calls` table is owned by the TypeORM migration in
// libs/persistence (Baseline). llm-router is a standalone service that does
// NOT run migrations, so it must not create the table itself — a prior
// runtime CREATE made an incompatible shape (id BIGSERIAL / error_message /
// observation_id TEXT) that shadowed the migrated schema and broke this
// INSERT wherever migrations ran first. Insert against the migrated columns.
function providerFromModel(model: string): string {
  const m = model.toLowerCase();
  if (/claude|opus|sonnet|haiku/.test(m)) return 'anthropic';
  if (/gpt|o1|o3|openai/.test(m)) return 'openai';
  if (/llama|qwen|gemma|phi|mistral|ollama/.test(m)) return 'ollama';
  return 'unknown';
}

export function logCall(entry: CallLogEntry): void {
  if (!pool) return;

  // Fire-and-forget — intentionally not awaited
  void (async () => {
    try {
      await pool!.query(
        `INSERT INTO llm_calls
           (service, tier, provider, model, input_tokens, output_tokens,
            latency_ms, success, error, observation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          'llm-router',
          entry.tier,
          entry.provider ?? providerFromModel(entry.model),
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
      logger.warn({ err }, 'Failed to log LLM call');
    }
  })();
}

export async function shutdownCallLogger(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
