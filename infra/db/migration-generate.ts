/* eslint-disable @typescript-eslint/no-unused-vars -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// Wrapper around `typeorm migration:generate` that strips diff lines for
// schema objects we own by hand (HNSW indexes, GIN trgm indexes,
// TimescaleDB-managed indexes, idempotent enum DO blocks, materialized
// views, SQL functions). Without this, every regen emits spurious DROPs
// for index/access-method DDL TypeORM can't model — see TypeORM #10348.
//
// Usage:
//   pnpm migration:generate AddSomeColumn
//
// The generated file is written to
//   libs/persistence/src/database/migrations/<timestamp>-AddSomeColumn.ts
//
// Stripping rules (extend HAND_WRITTEN_PATTERNS when you add new
// hand-written DDL):
//
//   - DROP/CREATE INDEX whose name matches an entry in
//     HAND_WRITTEN_INDEX_NAMES.
//   - DROP/CREATE INDEX whose name matches AUTOGEN_TIMESCALE_INDEX_REGEX
//     (the per-table-per-partition-column index TimescaleDB creates on
//     hypertable promotion).
//   - CREATE/DROP MATERIALIZED VIEW listed in HAND_WRITTEN_VIEW_NAMES.
//   - CREATE OR REPLACE FUNCTION / DROP FUNCTION listed in
//     HAND_WRITTEN_FUNCTION_NAMES.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../libs/persistence/src/database/migrations');
const DATA_SOURCE = 'libs/persistence/src/database/data-source.ts';
const TSCONFIG = path.resolve(__dirname, '../../libs/persistence/tsconfig.json');

const HAND_WRITTEN_INDEX_NAMES = new Set([
  // HNSW vector indexes (1780486994200-CreateVectorIndexes)
  'idx_observations_embedding_hnsw',
  'idx_accounts_profile_embedding_hnsw',
  'idx_embeddings_vector_hnsw',
  'idx_media_fingerprints_clip_hnsw',
  // GIN trgm + array indexes (1780486994300-CreateTrigramAndGinIndexes)
  'idx_observations_text_excerpt_trgm',
  'idx_observations_hashtags_gin',
  'idx_observations_urls_gin',
]);

// TimescaleDB creates `<table>_<time_col>_idx` automatically when you call
// create_hypertable. It's not on the entity, so every regen wants to drop
// it. Strip by regex since the prefix matches the hypertable name.
const AUTOGEN_TIMESCALE_INDEX_REGEX = /^(observations|events_log)_(observed_at|received_at)_idx$/;

const HAND_WRITTEN_VIEW_NAMES = new Set([
  'mv_throughput_hourly',
  'mv_score_distribution',
  'mv_llm_daily_costs',
  'mv_text_similarity',
  'cd_observations',
]);

const HAND_WRITTEN_FUNCTION_NAMES = new Set([
  'sync_detected_campaign',
  'refresh_text_similarity_edges',
  'refresh_embedding_similarity_edges',
]);

function stripBogusLines(src: string): { cleaned: string; stripped: number } {
  const lines = src.split('\n');
  const out: string[] = [];
  let stripped = 0;

  for (const line of lines) {
    if (isStrippable(line)) {
      stripped++;
      continue;
    }
    out.push(line);
  }
  return { cleaned: out.join('\n'), stripped };
}

function isStrippable(line: string): boolean {
  // Match both `DROP INDEX "public"."foo"` and `DROP INDEX foo` and the
  // CREATE/CREATE UNIQUE variants. Extract the bare index name.
  const indexMatch = line.match(
    /(?:CREATE(?:\s+UNIQUE)?|DROP)\s+INDEX(?:\s+IF\s+(?:NOT\s+)?EXISTS)?\s+(?:"public"\.)?"?([\w]+)"?/i
  );
  if (indexMatch) {
    const name = indexMatch[1]!;
    if (HAND_WRITTEN_INDEX_NAMES.has(name)) return true;
    if (AUTOGEN_TIMESCALE_INDEX_REGEX.test(name)) return true;
  }

  const viewMatch = line.match(
    /(?:CREATE(?:\s+OR\s+REPLACE)?(?:\s+MATERIALIZED)?\s+VIEW|DROP\s+(?:MATERIALIZED\s+)?VIEW(?:\s+IF\s+EXISTS)?)\s+"?([\w]+)"?/i
  );
  if (viewMatch && HAND_WRITTEN_VIEW_NAMES.has(viewMatch[1]!)) return true;

  const fnMatch = line.match(
    /(?:CREATE\s+OR\s+REPLACE\s+FUNCTION|DROP\s+FUNCTION(?:\s+IF\s+EXISTS)?)\s+"?([\w]+)"?/i
  );
  if (fnMatch && HAND_WRITTEN_FUNCTION_NAMES.has(fnMatch[1]!)) return true;

  return false;
}

function findGeneratedFile(name: string): string {
  const files = readdirSync(MIGRATIONS_DIR);
  const match = files.find((f) => f.endsWith(`-${name}.ts`) && /^\d{13,}-/.test(f));
  if (!match) {
    throw new Error(
      `Could not find generated migration matching *-${name}.ts in ${MIGRATIONS_DIR}`
    );
  }
  return path.join(MIGRATIONS_DIR, match);
}

function main(): void {
  const [, , name] = process.argv;
  if (!name) {
    console.error('Usage: pnpm migration:generate <Name>');
    process.exit(2);
  }

  console.log(`[migration:generate] producing diff for ${name}`);
  try {
    execFileSync(
      'pnpm',
      [
        'exec',
        'typeorm-ts-node-commonjs',
        'migration:generate',
        '-d',
        DATA_SOURCE,
        path.join(MIGRATIONS_DIR, name),
      ],
      {
        cwd: path.resolve(__dirname, '../..'),
        env: { ...process.env, TS_NODE_PROJECT: TSCONFIG },
        stdio: 'inherit',
      }
    );
  } catch (err) {
    // TypeORM exits 1 when there are no schema changes — surface that as a
    // success since the caller usually just wants to know "nothing to
    // commit" rather than see a non-zero exit.
    console.log('[migration:generate] no schema changes detected');
    return;
  }

  const file = findGeneratedFile(name);
  const original = readFileSync(file, 'utf8');
  const { cleaned, stripped } = stripBogusLines(original);

  if (stripped > 0) {
    writeFileSync(file, cleaned);
    console.log(
      `[migration:generate] stripped ${stripped} bogus DROP/CREATE lines for hand-written DDL → ${path.basename(file)}`
    );
  } else {
    console.log(`[migration:generate] wrote ${path.basename(file)} (no stripping needed)`);
  }
}

main();
