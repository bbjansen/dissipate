/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { getStore } from './store';
import { getShieldWsStatus } from './shield-ws';
import { getCacheStats } from './shield-cache';
import { getAuditStats } from './shield-audit';
import { EXTENSION_VERSION } from './types';

export async function handleRpc(
  method: string,
  params: Record<string, unknown> = {},
): Promise<{ data: unknown; error?: string }> {
  try {
    const store = await getStore();
    const configManager = new ConfigManager();

    switch (method) {
      case 'ping': {
        const tier = await configManager.getTier();
        const wsStatus = getShieldWsStatus();
        const cacheStats = getCacheStats();
        return {
          data: {
            version: EXTENSION_VERSION,
            tier,
            capabilities: ['rpc', 'observations', 'stats', 'settings', 'shield'],
            shield: { ws: wsStatus, cache: cacheStats },
          },
        };
      }

      case 'getStats': {
        const tier = await configManager.getTier();
        const collectorHash = await configManager.getCollectorHash();
        const apiBaseUrl = await configManager.getApiBaseUrl();

        const totalRows = await store.query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM observations');
        const total = totalRows[0]?.cnt ?? 0;

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [todayStart.toISOString()],
        );
        const today = todayRows[0]?.cnt ?? 0;

        const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const weekRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [weekStart.toISOString()],
        );
        const week = weekRows[0]?.cnt ?? 0;

        const platformRows = await store.query<{ platform: string; cnt: number }>(
          'SELECT platform, COUNT(*) as cnt FROM observations GROUP BY platform ORDER BY cnt DESC LIMIT 5',
        );
        const platforms = platformRows.map(r => ({ platform: r.platform, count: r.cnt }));

        const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const alertRows = await store.query<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM (
            SELECT text_hash FROM observations WHERE observed_at >= ?
            GROUP BY text_hash HAVING COUNT(DISTINCT author_id_hash) > 1
          )`,
          [alertCutoff],
        );
        const alerts = alertRows[0]?.cnt ?? 0;

        return {
          data: { total, today, week, platforms, alerts, tier, version: EXTENSION_VERSION, collectorHash, apiBaseUrl },
        };
      }

      case 'getObservations': {
        const limit = (params.limit as number) ?? 50;
        const offset = (params.offset as number) ?? 0;
        const items = await store.query(
          'SELECT * FROM observations ORDER BY observed_at DESC LIMIT ? OFFSET ?',
          [limit, offset],
        );
        const totalRows = await store.query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM observations');
        return { data: { items, total: totalRows[0]?.cnt ?? 0 } };
      }

      case 'getAccounts': {
        const limit = (params.limit as number) ?? 20;
        const items = await store.query(
          'SELECT * FROM accounts ORDER BY obs_count DESC LIMIT ?',
          [limit],
        );
        const totalRows = await store.query<{ cnt: number }>('SELECT COUNT(*) as cnt FROM accounts');
        return { data: { items, total: totalRows[0]?.cnt ?? 0 } };
      }

      case 'getCoActionAlerts': {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const items = await store.query(
          `SELECT text_hash, COUNT(DISTINCT author_id_hash) as author_count, MAX(observed_at) as latest
           FROM observations WHERE observed_at >= ?
           GROUP BY text_hash HAVING COUNT(DISTINCT author_id_hash) >= 3
           ORDER BY latest DESC LIMIT 20`,
          [since],
        );
        return { data: { items } };
      }

      case 'getNarratives': {
        const rows = await store.query<{ hashtags_json: string }>(
          "SELECT hashtags_json FROM observations WHERE hashtags_json IS NOT NULL AND hashtags_json != '[]'",
        );
        const counts: Record<string, number> = {};
        for (const row of rows) {
          try {
            const tags = JSON.parse(row.hashtags_json);
            for (const tag of tags) {
              counts[tag] = (counts[tag] ?? 0) + 1;
            }
          } catch { /* skip */ }
        }
        const items = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20)
          .map(([category, count]) => ({ category: `#${category}`, count }));
        return { data: { items } };
      }

      case 'getSourceBreakdown': {
        const items = await store.query<{ source: string; count: number }>(
          `SELECT source_app as source, COUNT(*) as count FROM observations
           WHERE source_app IS NOT NULL GROUP BY source_app ORDER BY count DESC`,
        );
        return { data: { items } };
      }

      case 'lookupAuthor': {
        const authorHash = params.author_id_hash as string;
        if (!authorHash) return { data: null, error: 'author_id_hash is required' };
        const authorRows = await store.query<{
          author_id_hash: string;
          platform: string;
          first_seen_at: string;
          last_seen_at: string;
          obs_count: number;
          followers: number | null;
          following: number | null;
          location: string | null;
        }>(
          'SELECT * FROM accounts WHERE author_id_hash = ? LIMIT 1',
          [authorHash],
        );
        return { data: authorRows[0] ?? null };
      }

      case 'getSettings': {
        const tier = await configManager.getTier();
        const filtersRaw = await new Promise<Record<string, unknown>>((resolve) => {
          chrome.storage.local.get({ dissipate_filter_rules: [], dissipate_notification_settings: {} }, resolve);
        });
        return {
          data: {
            tier,
            filters: filtersRaw['dissipate_filter_rules'] ?? [],
            notifications: filtersRaw['dissipate_notification_settings'] ?? {},
          },
        };
      }

      case 'updateSettings': {
        const updates: Record<string, unknown> = {};
        if (params.filters !== undefined) updates['dissipate_filter_rules'] = params.filters;
        if (params.notifications !== undefined) updates['dissipate_notification_settings'] = params.notifications;
        if (Object.keys(updates).length > 0) {
          await new Promise<void>((resolve) => chrome.storage.local.set(updates, resolve));
        }
        return { data: { ok: true } };
      }

      case 'getAuditStats': {
        const auditStats = await getAuditStats(store);
        return { data: auditStats };
      }

      default:
        return { data: null, error: `Unknown RPC method: ${method}` };
    }
  } catch (err) {
    return { data: null, error: String(err) };
  }
}
