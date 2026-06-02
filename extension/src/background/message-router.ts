/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { importHmacKey, hmacHex } from '../shared/crypto/hmac';
import { getStore } from './store';
import { handleObservationBatch } from './observation-handler';
import { handleRpc } from './rpc-handler';
import { authoriseMessage } from './message-policy';
import {
  checkAccount,
  checkAccountsBulk,
  getCacheStats,
  forceCacheSync,
} from './shield-cache';
import {
  insertAuditEvents,
  getAuditStats,
} from './shield-audit';
import type { AuditEvent } from './shield-audit';
import { getShieldWsStatus, reconnectShieldWs } from './shield-ws';
import { forceScoreSync } from './shield-score-sync';
import type { MessageEnvelope, RoutingResult, DebugStats, ExtensionStats } from './types';
import { EXTENSION_VERSION } from './types';
import {
  ObservationBatchMessage,
  SetTierMessage,
  RpcMessage,
} from '../shared/validation/messages';

// Signal tier changes via chrome.storage -- content scripts on dashboard pages
// listen for storage changes and forward to the page via postMessage.
function broadcastToDashboard(message: Record<string, unknown>): void {
  chrome.storage.local.set({ dissipate_broadcast: { ...message, ts: Date.now() } });
}

function updateBadge(alertCount: number): void {
  try {
    if (alertCount > 0) {
      chrome.action.setBadgeText({ text: alertCount > 99 ? '99+' : String(alertCount) });
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Badge API may not be available in all contexts
  }
}

async function fetchBackendAlertCount(): Promise<number> {
  try {
    const configManager = new ConfigManager();
    const apiBaseUrl = await configManager.getApiBaseUrl();
    const response = await fetch(`${apiBaseUrl}/v1/alerts?limit=1`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) return 0;
    const data = await response.json() as { meta?: { total?: number } };
    return data?.meta?.total ?? 0;
  } catch {
    return 0;
  }
}

export async function refreshBadge(): Promise<void> {
  try {
    const store = await getStore();
    const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const rows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM (
        SELECT text_hash FROM observations
        WHERE observed_at >= ?
        GROUP BY text_hash
        HAVING COUNT(DISTINCT author_id_hash) > 1
      )`,
      [alertCutoff]
    );
    const localAlerts = rows[0]?.cnt ?? 0;
    const backendAlerts = await fetchBackendAlertCount();
    updateBadge(localAlerts + backendAlerts);
  } catch {
    // Non-critical -- badge update is best-effort
  }
}

export async function routeMessage(
  message: MessageEnvelope,
  ensureHmacKey: () => Promise<void>,
  sender?: chrome.runtime.MessageSender,
): Promise<RoutingResult> {
  // Reject malformed envelopes before anything else — keeps every other
  // case below able to assume `message.type` is a string.
  if (!message || typeof message !== 'object' || typeof (message as { type?: unknown }).type !== 'string') {
    return { handled: false, error: 'Malformed message envelope' };
  }

  // CRITICAL-5 / HIGH-6/7/8 — gate every message by sender identity before
  // any handler runs. Privileged types (SET_API_BASE_URL, SET_JWT_TOKEN,
  // CLEAR_JWT_TOKEN, ROTATE_HMAC_KEY, SET_TIER) are only accepted from
  // internal extension contexts. Data types (OBSERVATION_BATCH, ...) are
  // also accepted from our own content scripts. Anything else — including
  // messages from another extension or from an unknown caller — is
  // rejected here, before the handler can mutate state or use the JWT.
  const authorisation = authoriseMessage(message.type, sender);
  if (!authorisation.allowed) {
    console.warn('[Dissipate SW] message rejected:', authorisation.reason);
    return { handled: false, error: authorisation.reason ?? 'unauthorised' };
  }

  switch (message.type) {
    case 'OBSERVATION_BATCH': {
      const parsed = ObservationBatchMessage.safeParse(message);
      if (!parsed.success) {
        console.warn('[Dissipate SW] OBSERVATION_BATCH validation failed:', parsed.error.format());
        return { handled: false, error: `Validation failed: ${parsed.error.message}` };
      }
      const result = await handleObservationBatch(parsed.data.payload, ensureHmacKey);
      // Refresh badge count after new observations are stored
      refreshBadge();
      return result;
    }

    case 'SELECTOR_VALIDATION':
      console.debug('[Dissipate SW] Selector validation:', message.payload);
      return { handled: true };

    case 'LOOKUP_IDENTITY': {
      const configManager = new ConfigManager();
      const isDebug = await configManager.getDebug();
      if (!isDebug) return { handled: true, data: null };
      const { hash } = message.payload as { hash: string };
      try {
        const store = await getStore();
        const rows = await store.query<{ raw_value: string; field_type: string; platform: string }>(
          'SELECT raw_value, field_type, platform FROM debug_identity_map WHERE hash = ?',
          [hash],
        );
        return { handled: true, data: rows[0] ?? null };
      } catch {
        return { handled: true, data: null };
      }
    }

    case 'BULK_LOOKUP_IDENTITIES': {
      const configManager = new ConfigManager();
      const isDebug = await configManager.getDebug();
      if (!isDebug) return { handled: true, data: {} };
      const { hashes } = message.payload as { hashes: string[] };
      try {
        const store = await getStore();
        const result: Record<string, string> = {};
        for (const h of hashes) {
          const rows = await store.query<{ raw_value: string }>(
            'SELECT raw_value FROM debug_identity_map WHERE hash = ?',
            [h],
          );
          if (rows[0]) result[h] = rows[0].raw_value;
        }
        return { handled: true, data: result };
      } catch {
        return { handled: true, data: {} };
      }
    }

    case 'GET_STATS': {
      const configManager = new ConfigManager();
      const tier = await configManager.getTier();
      const collectorHash = await configManager.getCollectorHash();
      const apiBaseUrl = await configManager.getApiBaseUrl();

      let totalObservations = 0;
      let todayObservations = 0;
      let weekObservations = 0;
      let coordinationAlerts = 0;
      let topPlatforms: Array<{ platform: string; count: number }> = [];
      let lastSyncTime: string | null = null;
      let pendingSync = 0;

      try {
        const store = await getStore();

        const totalRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations'
        );
        totalObservations = totalRows[0]?.cnt ?? 0;

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [todayStart.toISOString()]
        );
        todayObservations = todayRows[0]?.cnt ?? 0;

        const weekStart = new Date();
        weekStart.setDate(weekStart.getDate() - 7);
        weekStart.setHours(0, 0, 0, 0);
        const weekRows = await store.query<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM observations WHERE observed_at >= ?',
          [weekStart.toISOString()]
        );
        weekObservations = weekRows[0]?.cnt ?? 0;

        const platformRows = await store.query<{ platform: string; cnt: number }>(
          'SELECT platform, COUNT(*) as cnt FROM observations GROUP BY platform ORDER BY cnt DESC LIMIT 5'
        );
        topPlatforms = platformRows.map(r => ({ platform: r.platform, count: r.cnt }));

        // Coordination alerts: same text_hash by different authors within 24h
        const alertCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const alertRows = await store.query<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM (
            SELECT text_hash FROM observations
            WHERE observed_at >= ?
            GROUP BY text_hash
            HAVING COUNT(DISTINCT author_id_hash) > 1
          )`,
          [alertCutoff]
        );
        coordinationAlerts = alertRows[0]?.cnt ?? 0;

      } catch (err) {
        console.warn('[Dissipate SW] GET_STATS SQLite query failed:', err);
      }

      // Fetch backend alerts
      const backendAlerts = await fetchBackendAlertCount();

      // Update extension icon badge with combined count
      updateBadge(coordinationAlerts + backendAlerts);

      // Read last sync time from chrome.storage.local
      try {
        const syncData = await new Promise<Record<string, unknown>>((resolve) => {
          chrome.storage.local.get(
            { dissipate_last_sync_time: null, dissipate_pending_sync: 0 },
            resolve,
          );
        });
        lastSyncTime = (syncData['dissipate_last_sync_time'] as string) ?? null;
        pendingSync = (syncData['dissipate_pending_sync'] as number) ?? 0;
      } catch (err) {
        console.warn('[Dissipate SW] GET_STATS sync data read failed:', err);
      }

      // Debug stats -- only computed when debug mode is enabled
      const debugEnabled = await configManager.getDebug();
      let debugStats: DebugStats | null = null;

      if (debugEnabled) {
        try {
          const store = await getStore();
          const hmacKeyBytes = await configManager.getHmacKeyBytes();

          const authorRows = await store.query<{ cnt: number }>(
            'SELECT COUNT(DISTINCT author_id_hash) as cnt FROM observations'
          );
          const uniqueAuthors = authorRows[0]?.cnt ?? 0;

          const dupRows = await store.query<{ cnt: number }>(
            `SELECT SUM(c - 1) as cnt FROM (
              SELECT COUNT(*) as c FROM observations GROUP BY post_id_hash HAVING c > 1
            )`
          );
          const duplicateObservations = dupRows[0]?.cnt ?? 0;

          const dbRows = await store.query<{ obs: number; acc: number }>(
            `SELECT
              (SELECT COUNT(*) FROM observations) as obs,
              (SELECT COUNT(*) FROM accounts) as acc`
          );
          const dbSizeRows = (dbRows[0]?.obs ?? 0) + (dbRows[0]?.acc ?? 0);

          // Estimate storage usage from chrome.storage.local
          let storageBytes = 0;
          try {
            const usage = await new Promise<number>((resolve) => {
              chrome.storage.local.getBytesInUse(null, resolve);
            });
            storageBytes = usage;
          } catch {
            // getBytesInUse may not be available in all contexts
          }

          // Read last upload error
          let lastUploadError: string | null = null;
          try {
            const errData = await new Promise<Record<string, unknown>>((resolve) => {
              chrome.storage.local.get({ dissipate_last_upload_error: null }, resolve);
            });
            lastUploadError = (errData['dissipate_last_upload_error'] as string) ?? null;
          } catch {
            // Non-critical
          }

          debugStats = {
            uniqueAuthors,
            duplicateObservations,
            dbSizeRows,
            hmacKeyPresent: !!hmacKeyBytes,
            collectorHashFull: collectorHash,
            apiBaseUrl,
            lastUploadError,
            storageBytes,
          };
        } catch (err) {
          console.warn('[Dissipate SW] Debug stats query failed:', err);
        }
      }

      const stats: ExtensionStats = {
        totalObservations,
        todayObservations,
        weekObservations,
        topPlatforms,
        coordinationAlerts,
        backendAlerts,
        lastSyncTime,
        pendingSync,
        tier,
        collectorHash,
        apiBaseUrl,
        extensionVersion: EXTENSION_VERSION,
        debug: debugEnabled,
        debugStats,
      };

      return { handled: true, data: stats };
    }

    case 'CLEAR_DATA': {
      try {
        const store = await getStore();
        await store.run('DELETE FROM observations');
        await store.run('DELETE FROM accounts');
        console.log('[Dissipate SW] Local data cleared');
        return { handled: true };
      } catch (err) {
        console.warn('[Dissipate SW] CLEAR_DATA failed:', err);
        return { handled: false, error: String(err) };
      }
    }

    case 'SET_API_BASE_URL': {
      const configManager = new ConfigManager();
      try {
        const normalised = await configManager.setApiBaseUrl(message.payload);
        return { handled: true, data: { api_base_url: normalised } };
      } catch (err) {
        // Allowlist rejection (HIGH-6) — never persist, never silently accept.
        return { handled: false, error: (err as Error).message };
      }
    }

    case 'SET_TIER': {
      const tierParsed = SetTierMessage.safeParse(message);
      if (!tierParsed.success) {
        console.warn('[Dissipate SW] SET_TIER validation failed:', tierParsed.error.format());
        return { handled: false, error: `Validation failed: ${tierParsed.error.message}` };
      }
      const configManager = new ConfigManager();
      const newTier = tierParsed.data.payload;
      await configManager.setTier(newTier);
      // Notify all dashboard tabs about the tier change
      broadcastToDashboard({ type: 'dissipate:tier-changed', tier: newTier });
      return { handled: true };
    }

    case 'SET_DEBUG': {
      const configManager = new ConfigManager();
      await configManager.setDebug(message.payload as boolean);
      return { handled: true };
    }

    case 'RPC': {
      const rpcParsed = RpcMessage.safeParse(message);
      if (!rpcParsed.success) {
        console.warn('[Dissipate SW] RPC validation failed:', rpcParsed.error.format());
        return { handled: false, error: `Validation failed: ${rpcParsed.error.message}` };
      }
      const { method, params } = rpcParsed.data.payload;
      const result = await handleRpc(method, params ?? {});
      return result.error
        ? { handled: true, data: result.data, error: result.error }
        : { handled: true, data: result.data };
    }

    case 'SHIELD_CHECK_ACCOUNT': {
      const { handle } = message.payload as { handle: string };
      const result = checkAccount(handle);
      return { handled: true, data: result };
    }

    case 'SHIELD_CHECK_ACCOUNTS_BULK': {
      const { handles } = message.payload as { handles: string[] };
      const result = checkAccountsBulk(handles);
      return { handled: true, data: result };
    }

    case 'SHIELD_GET_STATUS': {
      const wsStatus = getShieldWsStatus();
      const cacheStats = getCacheStats();
      return {
        handled: true,
        data: {
          ws: wsStatus,
          cache: cacheStats,
        },
      };
    }

    case 'SHIELD_FORCE_SYNC': {
      forceCacheSync();
      return { handled: true };
    }

    case 'SHIELD_RECONNECT': {
      reconnectShieldWs();
      return { handled: true };
    }

    case 'SET_JWT_TOKEN': {
      const configManager = new ConfigManager();
      try {
        await configManager.setJwtToken(message.payload);
        return { handled: true };
      } catch (err) {
        // RS256-only validation rejected the token (HIGH-7/HIGH-8).
        return { handled: false, error: (err as Error).message };
      }
    }

    case 'CLEAR_JWT_TOKEN': {
      const configManager = new ConfigManager();
      await configManager.clearJwtToken();
      return { handled: true };
    }

    case 'SHIELD_REPORT_INTERACTION': {
      const report = message.payload as {
        platform: string;
        target_author_id_hash: string;
        target_post_id_hash: string;
        interaction_type: string;
        observed_at: string;
      };

      // Fire-and-forget: upload to API in the background
      (async () => {
        try {
          const configManager = new ConfigManager();
          const jwtToken = await configManager.getJwtToken();
          if (!jwtToken) return;

          const tier = await configManager.getTier();
          if (tier < 2) return;

          const apiBaseUrl = await configManager.getApiBaseUrl();
          const response = await fetch(`${apiBaseUrl}/v1/shield/interactions`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${jwtToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(report),
          });

          if (!response.ok) {
            console.warn('[Shield Interaction] API error:', response.status);
          }
        } catch (err) {
          console.warn('[Shield Interaction] Upload failed:', err);
        }
      })();

      return { handled: true };
    }

    case 'SHIELD_LOOKUP_SCORES': {
      const { authorId } = message.payload as { authorId: string };
      try {
        const store = await getStore();
        const configManager = new ConfigManager();
        const keyBytes = await configManager.getHmacKeyBytes();
        if (!keyBytes) return { handled: true, data: null };
        const hmacKey = await importHmacKey(keyBytes);
        const authorIdHash = await hmacHex(authorId.toLowerCase(), hmacKey);

        const rows = await store.query<{
          automation_score: number | null;
          coordination_score: number | null;
        }>(
          'SELECT automation_score, coordination_score FROM accounts WHERE author_id_hash = ?',
          [authorIdHash],
        );
        return { handled: true, data: rows[0] ?? null };
      } catch (err) {
        console.warn('[Dissipate SW] SHIELD_LOOKUP_SCORES failed:', err);
        return { handled: true, data: null };
      }
    }

    case 'SHIELD_COUNT_IDENTICAL': {
      const { authorId, textHash } = message.payload as { authorId: string; textHash: string };
      try {
        const store = await getStore();
        const configManager = new ConfigManager();
        const keyBytes = await configManager.getHmacKeyBytes();
        if (!keyBytes) return { handled: true, data: 0 };
        const hmacKey = await importHmacKey(keyBytes);
        const authorIdHash = await hmacHex(authorId.toLowerCase(), hmacKey);

        const rows = await store.query<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM observations
           WHERE author_id_hash = ? AND text_hash = ?`,
          [authorIdHash, textHash],
        );
        return { handled: true, data: rows[0]?.cnt ?? 0 };
      } catch (err) {
        console.warn('[Dissipate SW] SHIELD_COUNT_IDENTICAL failed:', err);
        return { handled: true, data: 0 };
      }
    }

    case 'SHIELD_AUDIT_LOG': {
      const { events } = message.payload as {
        events: Array<{
          post_id: string;
          rule_id: string;
          rule_type: string;
          action: string;
          matched_value: string;
        }>;
      };

      // Fire-and-forget: insert into local SQLite
      (async () => {
        try {
          const store = await getStore();
          const configManager = new ConfigManager();
          const keyBytes = await configManager.getHmacKeyBytes();

          // Pseudonymize post_id before storing in audit log
          let localHmacKey: CryptoKey | null = null;
          if (keyBytes) localHmacKey = await importHmacKey(keyBytes);

          const auditEvents: AuditEvent[] = [];
          for (const e of events) {
            const postIdHash = localHmacKey
              ? await hmacHex(e.post_id.toLowerCase(), localHmacKey)
              : e.post_id;

            auditEvents.push({
              post_id_hash: postIdHash,
              rule_id: e.rule_id,
              rule_type: e.rule_type,
              action: e.action,
              matched_value: e.matched_value,
              created_at: new Date().toISOString(),
            });
          }

          await insertAuditEvents(store, auditEvents);
        } catch (err) {
          console.warn('[Dissipate SW] SHIELD_AUDIT_LOG insert failed:', err);
        }
      })();

      return { handled: true };
    }

    case 'SHIELD_AUDIT_STATS': {
      try {
        const store = await getStore();
        const stats = await getAuditStats(store);
        return { handled: true, data: stats };
      } catch (err) {
        console.warn('[Dissipate SW] SHIELD_AUDIT_STATS failed:', err);
        return { handled: true, data: null };
      }
    }

    case 'SHIELD_SYNC_SCORES': {
      forceScoreSync();
      return { handled: true };
    }

    default:
      return { handled: false, error: `Unknown message type: ${message.type}` };
  }
}
