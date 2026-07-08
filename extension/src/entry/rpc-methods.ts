/// <reference types="chrome"/>
/**
 * entry/rpc-methods.ts — Generic RPC method map for the Shield dashboard.
 *
 * The dashboard talks to the extension via `window.postMessage` → the
 * dashboard-bridge content script → `chrome.runtime.sendMessage({ type: 'RPC',
 * payload: { method, params } })`. This file registers the single `RPC`
 * router handler and dispatches `payload.method` to a small map of local
 * read/write functions.
 *
 * Every method resolves from data the extension already holds locally:
 *   - the SQLite `observations` / `accounts` tables,
 *   - the shield `filter_audit` table,
 *   - the typed KV preference stores (filters / notifications / overlay),
 *   - the local tier.
 *
 * Methods that have no local data source (narratives require server-side
 * classification) return a well-formed empty shape — never an error — so the
 * consuming panel renders its empty state instead of an error banner.
 *
 * This lives under `entry/` because it is the composition root: it is the only
 * layer permitted to import from more than one feature module.
 */

import { defineHandlers, type HandlerMap } from '../messaging/handler-registry';
import { getTier } from '../modules/config';
import {
  getAuditStats as getShieldAuditStats,
  getAuditEvents as getShieldAuditEvents,
  getShieldCacheStats,
} from '../modules/shield';
import type { AuditStats } from '../modules/shield';
import {
  filterRulesStore,
  notificationSettingsStore,
  type FilterRules,
} from '../storage/kv/namespaces/notifications.kv';
import {
  overlayEnabledStore,
  overlayMinSeverityStore,
  type Severity,
} from '../storage/kv/namespaces/tier-state.kv';
import type { SqliteDriver } from '../storage/sqlite/driver';

// ── Dependencies ──────────────────────────────────────────────────────────────

export interface RpcDeps {
  /** Open SQLite driver (migrated). */
  db: SqliteDriver;
  /** Extension version string surfaced in `getStats`. */
  version: string;
}

// ── Param helpers ─────────────────────────────────────────────────────────────

type Params = Record<string, unknown>;

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

const VALID_SEVERITIES: readonly Severity[] = ['low', 'medium', 'high', 'critical'];

async function countScalar(db: SqliteDriver, sql: string, args: unknown[] = []): Promise<number> {
  const rows = await db.query<{ n: number }>(sql, args);
  return rows[0]?.n ?? 0;
}

// ── Methods ───────────────────────────────────────────────────────────────────

interface Stats {
  total: number;
  today: number;
  week: number;
  tier: number;
  version: string;
  alerts: number;
  platforms: Array<{ platform: string; count: number }>;
}

async function getStats(db: SqliteDriver, version: string): Promise<Stats> {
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

interface ObservationRow {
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

async function getObservations(
  db: SqliteDriver,
  params: Params
): Promise<{ items: ObservationRow[]; total: number }> {
  const limit = clampInt(params.limit, 50, 1, 1000);
  const offset = clampInt(params.offset, 0, 0, 1_000_000);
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

interface AccountRow {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

async function getAccounts(
  db: SqliteDriver,
  params: Params
): Promise<{ items: AccountRow[]; total: number }> {
  const limit = clampInt(params.limit, 20, 1, 500);
  const offset = clampInt(params.offset, 0, 0, 1_000_000);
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

async function getAccount(db: SqliteDriver, params: Params): Promise<AccountRow | null> {
  const hash = typeof params.id === 'string' ? params.id : null;
  if (!hash) return null;
  const rows = await db.query<AccountRow>(
    `SELECT author_id_hash, platform, first_seen_at, last_seen_at, obs_count, followers, following
     FROM accounts WHERE author_id_hash = ? LIMIT 1`,
    [hash]
  );
  return rows[0] ?? null;
}

async function getAccountObservations(
  db: SqliteDriver,
  params: Params
): Promise<{ items: ObservationRow[]; total: number }> {
  const hash = typeof params.id === 'string' ? params.id : null;
  if (!hash) return { items: [], total: 0 };
  const limit = clampInt(params.limit, 50, 1, 1000);
  const offset = clampInt(params.offset, 0, 0, 1_000_000);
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

async function getSourceBreakdown(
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

async function getCoActionAlerts(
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
function getNarratives(): { items: Array<{ category: string; count: number }> } {
  return { items: [] };
}

interface Settings {
  tier: number;
  filters: FilterRules;
  notifications: Record<string, unknown>;
  overlayEnabled: boolean;
  overlayMinSeverity: Severity;
}

async function getSettings(): Promise<Settings> {
  const [tier, filters, notifications, overlayEnabled, overlayMinSeverity] = await Promise.all([
    getTier(),
    filterRulesStore.get(),
    notificationSettingsStore.get(),
    overlayEnabledStore.get(),
    overlayMinSeverityStore.get(),
  ]);
  return {
    tier,
    filters: filters ?? [],
    notifications: notifications ?? {},
    overlayEnabled: overlayEnabled ?? true,
    overlayMinSeverity: overlayMinSeverity ?? 'low',
  };
}

/**
 * Persist UI preference changes. Deliberately scoped to non-privileged
 * preferences (filters, notifications, overlay). Tier is NOT mutable here —
 * tier changes flow through the guarded SET_TIER message so the RPC bridge
 * (reachable from a content script) cannot escalate entitlement.
 */
async function updateSettings(params: Params): Promise<Settings> {
  if (Array.isArray(params.filters)) {
    await filterRulesStore.set(params.filters as FilterRules);
  }
  if (params.notifications && typeof params.notifications === 'object') {
    await notificationSettingsStore.set(params.notifications as Record<string, unknown>);
  }
  if (typeof params.overlayEnabled === 'boolean') {
    await overlayEnabledStore.set(params.overlayEnabled);
  }
  if (
    typeof params.overlayMinSeverity === 'string' &&
    VALID_SEVERITIES.includes(params.overlayMinSeverity as Severity)
  ) {
    await overlayMinSeverityStore.set(params.overlayMinSeverity as Severity);
  }
  return getSettings();
}

/**
 * Compact snapshot for the dashboard home "personal threat" card. Derives a
 * 0–100 feed-health score from the ratio of flagged/blocked events to the
 * day's observations — 100 when nothing was flagged.
 */
async function getPersonalData(
  db: SqliteDriver,
  version: string
): Promise<{ feedHealthScore: number; total: number; today: number; alerts: number; tier: number }> {
  // Serialised: both touch the single wa-sqlite connection.
  const stats = await getStats(db, version);
  const audit = await getShieldAuditStats(db);
  const flagged = audit.threats_blocked_today + audit.accounts_flagged_today;
  const denom = Math.max(stats.today, flagged, 1);
  const feedHealthScore = Math.max(0, Math.min(100, Math.round(100 - (flagged / denom) * 100)));
  return {
    feedHealthScore,
    total: stats.total,
    today: stats.today,
    alerts: stats.alerts,
    tier: stats.tier,
  };
}

// ── Method map + router handler ────────────────────────────────────────────────

export function createRpcHandlers(deps: RpcDeps): HandlerMap {
  const methods: Record<string, (params: Params) => Promise<unknown>> = {
    getStats: () => getStats(deps.db, deps.version),
    getObservations: (p) => getObservations(deps.db, p),
    getAccounts: (p) => getAccounts(deps.db, p),
    getAccount: (p) => getAccount(deps.db, p),
    getAccountObservations: (p) => getAccountObservations(deps.db, p),
    getSourceBreakdown: () => getSourceBreakdown(deps.db),
    getCoActionAlerts: () => getCoActionAlerts(deps.db),
    getNarratives: () => Promise.resolve(getNarratives()),
    getAuditStats: (): Promise<AuditStats> => getShieldAuditStats(deps.db),
    getAuditEvents: (p) =>
      getShieldAuditEvents(
        deps.db,
        clampInt(p.limit, 50, 1, 500),
        clampInt(p.offset, 0, 0, 1_000_000)
      ),
    getCacheStats: () => Promise.resolve(getShieldCacheStats()),
    getSettings: () => getSettings(),
    updateSettings: (p) => updateSettings(p),
    getPersonalData: () => getPersonalData(deps.db, deps.version),
  };

  return defineHandlers({
    RPC: async (msg) => {
      const payload = (msg as { payload?: { method?: string; params?: Params } }).payload;
      const method = payload?.method;
      const params = payload?.params ?? {};
      if (typeof method !== 'string' || !(method in methods)) {
        throw new Error(`Unknown RPC method: ${String(method)}`);
      }
      return methods[method]!(params);
    },
  });
}

/** Exported for direct unit testing of the dispatch surface. */
export const __rpcInternals = {
  getStats,
  getObservations,
  getAccounts,
  getAccount,
  getAccountObservations,
  getSourceBreakdown,
  getCoActionAlerts,
  getNarratives,
  getSettings,
  updateSettings,
  getPersonalData,
} as const;
