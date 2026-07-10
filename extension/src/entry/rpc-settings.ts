/// <reference types="chrome"/>
/**
 * entry/rpc-settings.ts — Preference reads/writes + the personal-data card,
 * backing the dashboard RPC surface. Extracted from the rpc-methods
 * composition root so each file stays focused.
 */

import { getTier } from '../modules/config';
import { getAuditStats as getShieldAuditStats } from '../modules/shield';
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
import { getStats, type Params } from './rpc-reads';

const VALID_SEVERITIES: readonly Severity[] = ['low', 'medium', 'high', 'critical'];

export interface Settings {
  tier: number;
  filters: FilterRules;
  notifications: Record<string, unknown>;
  overlayEnabled: boolean;
  overlayMinSeverity: Severity;
}

export async function getSettings(): Promise<Settings> {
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
export async function updateSettings(params: Params): Promise<Settings> {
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
export async function getPersonalData(
  db: SqliteDriver,
  version: string
): Promise<{
  feedHealthScore: number;
  total: number;
  today: number;
  alerts: number;
  tier: number;
}> {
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
