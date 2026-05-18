/// <reference types="chrome"/>

import type { ExtensionStats } from '../background/service-worker';

// ── Helpers ─────────────────────────────────────────────────────────────────

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function sendMessage<T>(type: string, payload?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, payload }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message ?? 'sendMessage failed'));
        return;
      }
      resolve(response as T);
    });
  });
}

// ── Toast ───────────────────────────────────────────────────────────────────

let toastTimer: ReturnType<typeof setTimeout> | null = null;

function showToast(message: string): void {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2000);
}

// ── Tab switching ───────────────────────────────────────────────────────────

function initTabs(): void {
  const tabs = document.querySelectorAll<HTMLButtonElement>('.tab');
  const panels = document.querySelectorAll<HTMLDivElement>('.tab-panel');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset['tab'];
      tabs.forEach(t => t.classList.toggle('active', t === tab));
      panels.forEach(p => p.classList.toggle('active', p.id === `panel-${target}`));
    });
  });
}

// ── Platform display names ──────────────────────────────────────────────────

const PLATFORM_LABELS: Record<string, string> = {
  x_twitter: 'X / Twitter',
  reddit: 'Reddit',
  reddit_old: 'Reddit (Old)',
  facebook: 'Facebook',
  instagram: 'Instagram',
  bluesky: 'Bluesky',
  tiktok: 'TikTok',
  mastodon: 'Mastodon',
  youtube: 'YouTube',
  telegram: 'Telegram',
};

// ── Dashboard ───────────────────────────────────────────────────────────────

const TIER_LABELS: Record<number, string> = {
  1: 'Tier 1 -- Local Only',
  2: 'Tier 2 -- Server Sync',
  3: 'Tier 3 -- Anonymous',
};

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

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

function setSyncDot(parent: HTMLElement, color: 'green' | 'yellow' | 'gray', label: string): void {
  parent.textContent = '';
  const dot = document.createElement('span');
  dot.className = `sync-dot ${color}`;
  parent.appendChild(dot);
  parent.appendChild(document.createTextNode(label));
}

async function loadDashboard(): Promise<void> {
  const loadingEl = $('dashboard-loading');
  const contentEl = $('dashboard-content');

  try {
    const response = await sendMessage<{ handled: boolean; data?: ExtensionStats }>('GET_STATS');

    if (!response.handled || !response.data) {
      loadingEl.textContent = 'Unable to load stats';
      return;
    }

    const stats = response.data;

    // Populate stat cards
    $('stat-total').textContent = formatNumber(stats.totalObservations);
    $('stat-today').textContent = formatNumber(stats.todayObservations);
    $('stat-week').textContent = formatNumber(stats.weekObservations);

    const alertsEl = $('stat-alerts');
    alertsEl.textContent = formatNumber(stats.coordinationAlerts);
    if (stats.coordinationAlerts > 0) {
      alertsEl.classList.add('warning');
    }

    // Platform list — built via DOM methods to avoid innerHTML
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

    // Sync status
    const syncStatusEl = $('sync-status');
    const syncLastEl = $('sync-last-time');
    const syncPendingEl = $('sync-pending');

    if (stats.tier === 1) {
      setSyncDot(syncStatusEl, 'gray', 'Local only');
      syncLastEl.textContent = 'N/A (Tier 1)';
      syncPendingEl.textContent = 'N/A';
    } else if (stats.lastSyncTime) {
      setSyncDot(syncStatusEl, 'green', 'Connected');
      syncStatusEl.classList.add('ok');
      syncLastEl.textContent = formatRelativeTime(stats.lastSyncTime);
      syncPendingEl.textContent = `${stats.pendingSync} observations`;
      if (stats.pendingSync > 0) {
        syncPendingEl.classList.add('pending');
      }
    } else {
      setSyncDot(syncStatusEl, 'yellow', 'Not yet synced');
      syncStatusEl.classList.add('pending');
      syncLastEl.textContent = 'Never';
      syncPendingEl.textContent = `${stats.pendingSync} observations`;
    }

    // Current tier display
    $('current-tier').textContent = TIER_LABELS[stats.tier] ?? `Tier ${stats.tier}`;

    // Version label in header
    $('version-label').textContent = `v${stats.extensionVersion}`;

    // Show content, hide loading
    loadingEl.style.display = 'none';
    contentEl.style.display = 'block';
  } catch (err) {
    console.error('[Dissipate Popup] Failed to load stats:', err);
    loadingEl.textContent = 'Failed to connect to service worker';
  }
}

// ── Settings ────────────────────────────────────────────────────────────────

async function loadSettings(): Promise<void> {
  try {
    const response = await sendMessage<{ handled: boolean; data?: ExtensionStats }>('GET_STATS');
    if (!response.handled || !response.data) return;

    const stats = response.data;

    // Select current tier card
    selectTierCard(stats.tier);

    // API URL
    const apiInput = $('api-url-input') as HTMLInputElement;
    apiInput.value = stats.apiBaseUrl;

    // Collector hash (truncated for display)
    const hashDisplay = $('collector-hash-display');
    if (stats.collectorHash) {
      const hash = stats.collectorHash;
      hashDisplay.textContent = hash.length > 20
        ? `${hash.slice(0, 10)}...${hash.slice(-10)}`
        : hash;
      hashDisplay.title = hash;
    } else {
      hashDisplay.textContent = 'Not configured';
    }

    // Version
    $('about-version').textContent = stats.extensionVersion;
  } catch (err) {
    console.error('[Dissipate Popup] Failed to load settings:', err);
  }
}

function selectTierCard(tier: number): void {
  document.querySelectorAll('.tier-card').forEach((card) => {
    card.classList.toggle('selected', card.id === `tier-${tier}`);
  });
}

function initSettings(): void {
  // Tier selection
  document.querySelectorAll<HTMLDivElement>('.tier-card').forEach((card) => {
    card.addEventListener('click', async () => {
      const tier = parseInt(card.dataset['tier'] ?? '1', 10) as 1 | 2 | 3;
      selectTierCard(tier);
      await sendMessage('SET_TIER', tier);
      showToast('Tier updated');
    });
  });

  // Save API URL
  $('save-api-url').addEventListener('click', async () => {
    const input = $('api-url-input') as HTMLInputElement;
    const url = input.value.trim();
    if (!url) {
      showToast('Please enter a URL');
      return;
    }
    try {
      new URL(url); // validate
    } catch {
      showToast('Invalid URL format');
      return;
    }
    await sendMessage('SET_API_BASE_URL', url);
    showToast('API URL saved');
  });

  // Clear data button
  $('clear-data-btn').addEventListener('click', async () => {
    const btn = $('clear-data-btn') as HTMLButtonElement;
    if (btn.dataset['confirming'] === 'true') {
      btn.disabled = true;
      btn.textContent = 'Clearing...';
      try {
        await sendMessage('CLEAR_DATA');
        showToast('Local data cleared');
        // Refresh dashboard stats
        await loadDashboard();
      } catch (err) {
        showToast('Failed to clear data');
        console.error('[Dissipate Popup] Clear data error:', err);
      }
      btn.disabled = false;
      btn.textContent = 'Clear All Local Data';
      delete btn.dataset['confirming'];
    } else {
      btn.dataset['confirming'] = 'true';
      btn.textContent = 'Confirm Clear?';
      setTimeout(() => {
        if (btn.dataset['confirming'] === 'true') {
          btn.textContent = 'Clear All Local Data';
          delete btn.dataset['confirming'];
        }
      }, 3000);
    }
  });
}

// ── Init ────────────────────────────────────────────────────────────────────

async function init(): Promise<void> {
  initTabs();
  initSettings();
  await Promise.all([loadDashboard(), loadSettings()]);
}

init();
