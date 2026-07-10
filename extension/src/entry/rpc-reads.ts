/// <reference types="chrome"/>
/**
 * entry/rpc-reads.ts — Local read queries backing the dashboard RPC surface.
 *
 * Extracted from the rpc-methods composition root so each file stays focused.
 * Every query resolves from data the extension already holds locally (the
 * SQLite observations/accounts tables + the local tier).
 */

import { getTier } from '../modules/config';
import type { SqliteDriver } from '../storage/sqlite/driver';

export type Params = Record<string, unknown>;

export function clampInt(
  value: unknown,
  fallback: number,
  bounds: readonly [min: number, max: number]
): number {
  const [min, max] = bounds;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

async function countScalar(db: SqliteDriver, sql: string, args: unknown[] = []): Promise<number> {
  const rows = await db.query<{ n: number }>(sql, args);
  return rows[0]?.n ?? 0;
}

export interface Stats {
  total: number;
  today: number;
  week: number;
  tier: number;
  version: string;
  alerts: number;
  platforms: Array<{ platform: string; count: number }>;
}

export async function getStats(db: SqliteDriver, version: string): Promise<Stats> {
  // wa-sqlite holds a single connection that is not re-entrant, so DB reads
  // must be serialised — never issued concurrently via Promise.all.
  const total = await countScalar(db, `SELECT COUNT(*) AS n FROM observations`);
  const today = await countScalar(
    db,
    `SELECT COUNT(*) AS n FROM observations WHERE date(observed_at) = date('now')`
  );
  const week = await countScalar(
    db,
    `SELECT COUNT(*) AS n FROM observations WHERE observed_at > datetime('now', '-7 days')`
  );
  const platforms = await db.query<{ platform: string; count: number }>(
    `SELECT platform, COUNT(*) AS count FROM observations GROUP BY platform ORDER BY count DESC`
  );
  // "alerts" = distinct texts posted by >1 author in the last 24h (co-action).
  const alerts = await countScalar(
    db,
    `SELECT COUNT(*) AS n FROM (
       SELECT text_hash FROM observations
       WHERE observed_at > datetime('now', '-1 day')
       GROUP BY text_hash HAVING COUNT(DISTINCT author_id_hash) > 1
     )`
  );
  const tier = await getTier();
  return {
    total,
    today,
    week,
    tier,
    version,
    alerts,
    platforms: platforms.map((p) => ({ platform: p.platform, count: p.count })),
  };
}

export interface ObservationRow {
  id: number;
  platform: string;
  post_id_hash: string;
  author_id_hash: string;
  observed_at: string;
  obs_type: string;
  text_excerpt: string;
  text_length: number;
  likes: number;
  reposts: number;
  replies: number;
  views: number;
  has_url: number;
  has_media: number;
  hashtags_json: string;
}

export async function getObservations(
  db: SqliteDriver,
  params: Params
): Promise<{ items: ObservationRow[]; total: number }> {
  const limit = clampInt(params.limit, 50, [1, 1000]);
  const offset = clampInt(params.offset, 0, [0, 1_000_000]);
  const platform =
    typeof params.filter === 'string'
      ? params.filter
      : typeof params.platform === 'string'
        ? params.platform
        : null;
  const where = platform ? `WHERE platform = ?` : '';
  const whereArgs = platform ? [platform] : [];

  const items = await db.query<ObservationRow>(
    `SELECT id, platform, post_id_hash, author_id_hash, observed_at, obs_type,
            COALESCE(text_excerpt, '') AS text_excerpt, text_length,
            likes, reposts, replies, views, has_url, has_media, hashtags_json
     FROM observations ${where}
     ORDER BY observed_at DESC
     LIMIT ? OFFSET ?`,
    [...whereArgs, limit, offset]
  );
  const total = await countScalar(db, `SELECT COUNT(*) AS n FROM observations ${where}`, whereArgs);
  return { items, total };
}

export interface AccountRow {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

export async function getAccounts(
  db: SqliteDriver,
  params: Params
): Promise<{ items: AccountRow[]; total: number }> {
  const limit = clampInt(params.limit, 20, [1, 500]);
  const offset = clampInt(params.offset, 0, [0, 1_000_000]);
  const items = await db.query<AccountRow>(
    `SELECT author_id_hash, platform, first_seen_at, last_seen_at, obs_count, followers, following
     FROM accounts
     ORDER BY obs_count DESC, last_seen_at DESC
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );
  const total = await countScalar(db, `SELECT COUNT(*) AS n FROM accounts`);
  return { items, total };
}

export async function getAccount(db: SqliteDriver, params: Params): Promise<AccountRow | null> {
  const hash = typeof params.id === 'string' ? params.id : null;
  if (!hash) return null;
  const rows = await db.query<AccountRow>(
    `SELECT author_id_hash, platform, first_seen_at, last_seen_at, obs_count, followers, following
     FROM accounts WHERE author_id_hash = ? LIMIT 1`,
    [hash]
  );
  return rows[0] ?? null;
}

export async function getAccountObservations(
  db: SqliteDriver,
  params: Params
): Promise<{ items: ObservationRow[]; total: number }> {
  const hash = typeof params.id === 'string' ? params.id : null;
  if (!hash) return { items: [], total: 0 };
  const limit = clampInt(params.limit, 50, [1, 1000]);
  const offset = clampInt(params.offset, 0, [0, 1_000_000]);
  const items = await db.query<ObservationRow>(
    `SELECT id, platform, post_id_hash, author_id_hash, observed_at, obs_type,
            COALESCE(text_excerpt, '') AS text_excerpt, text_length,
            likes, reposts, replies, views, has_url, has_media, hashtags_json
     FROM observations WHERE author_id_hash = ?
     ORDER BY observed_at DESC
     LIMIT ? OFFSET ?`,
    [hash, limit, offset]
  );
  const total = await countScalar(
    db,
    `SELECT COUNT(*) AS n FROM observations WHERE author_id_hash = ?`,
    [hash]
  );
  return { items, total };
}

export async function getSourceBreakdown(
  db: SqliteDriver
): Promise<{ items: Array<{ source: string; count: number }> }> {
  const items = await db.query<{ source: string; count: number }>(
    `SELECT COALESCE(NULLIF(source_app, ''), 'unknown') AS source, COUNT(*) AS count
     FROM observations
     GROUP BY source
     ORDER BY count DESC
     LIMIT 20`
  );
  return { items };
}

export async function getCoActionAlerts(
  db: SqliteDriver
): Promise<{ items: Array<{ text_hash: string; author_count: number; latest: string }> }> {
  const items = await db.query<{ text_hash: string; author_count: number; latest: string }>(
    `SELECT text_hash,
            COUNT(DISTINCT author_id_hash) AS author_count,
            MAX(observed_at) AS latest
     FROM observations
     WHERE observed_at > datetime('now', '-1 day')
     GROUP BY text_hash
     HAVING author_count > 1
     ORDER BY author_count DESC, latest DESC
     LIMIT 20`
  );
  return { items };
}

/**
 * Narrative/topic categories require server-side classification that the
 * extension does not perform locally. Return an empty, well-formed shape so
 * the panel shows its empty state rather than an error.
 */
export function getNarratives(): { items: Array<{ category: string; count: number }> } {
  return { items: [] };
}
