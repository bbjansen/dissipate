/// <reference types="chrome"/>

/**
 * Main dashboard view — total / today / week counters, top-platforms list,
 * sync-status row, alert banner, and tier-pill refresh.
 */

import type { ExtensionStats } from '../../modules/diagnostics/types';

import { showConnectView } from './popup.connect';
import { PLATFORM_LABELS } from './popup.constants';
import { updateTierPill } from './popup.tier-pill';
import { $, formatNumber, formatRelativeTime, sendMessage } from './popup.utils';

function buildPlatformRow(name: string, count: string): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'platform-row';

  const nameSpan = document.createElement('span');
  nameSpan.className = 'platform-name';
  nameSpan.textContent = name;

  const countSpan = document.createElement('span');
  countSpan.className = 'platform-count';
  countSpan.textContent = count;

  row.appendChild(nameSpan);
  row.appendChild(countSpan);
  return row;
}

function renderAlertBanner(stats: ExtensionStats): void {
  const alertBanner = $('alert-banner');
  const totalAlerts = stats.coordinationAlerts + (stats.backendAlerts ?? 0);
  if (totalAlerts > 0) {
    $('alert-count').textContent = String(totalAlerts);
    alertBanner.classList.add('visible');
  } else {
    alertBanner.classList.remove('visible');
  }
}

function renderPlatformList(stats: ExtensionStats): void {
  const platformList = $('platform-list');
  platformList.textContent = '';
  if (stats.topPlatforms.length > 0) {
    for (const p of stats.topPlatforms) {
      const label = PLATFORM_LABELS[p.platform] ?? p.platform;
      platformList.appendChild(buildPlatformRow(label, formatNumber(p.count)));
    }
  } else {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No observations yet';
    platformList.appendChild(empty);
  }
}

function renderSyncRow(stats: ExtensionStats): void {
  const syncRow = $('sync-row');
  const syncDot = $('sync-dot');
  const syncText = $('sync-status-text');
  const syncDetail = $('sync-detail');

  if (stats.tier < 2) {
    syncRow.classList.remove('visible');
    return;
  }

  syncRow.classList.add('visible');
  if (stats.lastSyncTime) {
    syncDot.className = 'sync-dot green';
    syncText.textContent = 'Synced';
    syncDetail.textContent = formatRelativeTime(stats.lastSyncTime);
  } else if (stats.pendingSync > 0) {
    syncDot.className = 'sync-dot yellow';
    syncText.textContent = 'Pending';
    syncDetail.textContent = `${stats.pendingSync} queued`;
  } else {
    syncDot.className = 'sync-dot gray';
    syncText.textContent = 'Idle';
    syncDetail.textContent = 'Never synced';
  }
}

export async function loadDashboard(): Promise<void> {
  const loadingEl = $('dashboard-loading');
  const contentEl = $('dashboard-content');

  try {
    const response = await sendMessage<{
      ok: boolean;
      value?: { data?: ExtensionStats };
    }>('GET_STATS');

    if (!response.ok || !response.value?.data) {
      loadingEl.textContent = 'Unable to load stats';
      return;
    }

    const stats = response.value.data;

    // No collector id yet → first-run connect view instead of the dashboard.
    if (!stats.collectorHash) {
      showConnectView(stats.apiBaseUrl, stats.dashboardUrl);
      return;
    }

    $('stat-total').textContent = formatNumber(stats.totalObservations);
    $('stat-today').textContent = formatNumber(stats.todayObservations);
    $('stat-week').textContent = formatNumber(stats.weekObservations);

    renderAlertBanner(stats);
    renderPlatformList(stats);
    renderSyncRow(stats);
    updateTierPill(stats.tier);

    $('version-label').textContent = `v${stats.extensionVersion}`;

    $('connect-view').style.display = 'none';
    loadingEl.style.display = 'none';
    contentEl.style.display = 'block';
  } catch (err) {
    console.error('[Dissipate Popup] Failed to load stats:', err);
    loadingEl.textContent = 'Failed to connect';
  }
}
