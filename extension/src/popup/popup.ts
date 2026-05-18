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

const TIER_PILL_LABELS: Record<number, string> = {
  1: 'Private',
  2: 'Connected',
  3: 'Aggregate',
};

// ── Formatting ──────────────────────────────────────────────────────────────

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

// ── View switching ──────────────────────────────────────────────────────────

function showSettings(): void {
  $('main-view').style.display = 'none';
  $('alert-banner').classList.remove('visible');
  $('settings-panel').classList.add('visible');
}

function showMain(): void {
  $('settings-panel').classList.remove('visible');
  $('main-view').style.display = 'block';
  loadDashboard();
}

// ── Tier pill ───────────────────────────────────────────────────────────────

function updateTierPill(tier: number): void {
  const pill = $('tier-pill');
  pill.textContent = TIER_PILL_LABELS[tier] ?? `Tier ${tier}`;
  pill.dataset['tier'] = String(tier);
  $('footer-tier').textContent = TIER_PILL_LABELS[tier] ?? `Tier ${tier}`;
}

// ── Dashboard ───────────────────────────────────────────────────────────────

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

    // Stats
    $('stat-total').textContent = formatNumber(stats.totalObservations);
    $('stat-today').textContent = formatNumber(stats.todayObservations);
    $('stat-week').textContent = formatNumber(stats.weekObservations);

    // Alert banner — combine local coordination alerts + backend alerts
    const alertBanner = $('alert-banner');
    const totalAlerts = stats.coordinationAlerts + (stats.backendAlerts ?? 0);
    if (totalAlerts > 0) {
      $('alert-count').textContent = String(totalAlerts);
      alertBanner.classList.add('visible');
    } else {
      alertBanner.classList.remove('visible');
    }

    // Platforms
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

    // Sync row — only show for tier 2/3
    const syncRow = $('sync-row');
    const syncDot = $('sync-dot');
    const syncText = $('sync-status-text');
    const syncDetail = $('sync-detail');

    if (stats.tier >= 2) {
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
    } else {
      syncRow.classList.remove('visible');
    }

    // Tier pill
    updateTierPill(stats.tier);

    // Version
    $('version-label').textContent = `v${stats.extensionVersion}`;

    loadingEl.style.display = 'none';
    contentEl.style.display = 'block';
  } catch (err) {
    console.error('[Dissipate Popup] Failed to load stats:', err);
    loadingEl.textContent = 'Failed to connect';
  }
}

// ── Settings ────────────────────────────────────────────────────────────────

function selectTierCard(tier: number): void {
  document.querySelectorAll('.tier-card').forEach((card) => {
    card.classList.toggle('selected', card.id === `tier-${tier}`);
  });
}

async function loadSettings(): Promise<void> {
  try {
    const response = await sendMessage<{ handled: boolean; data?: ExtensionStats }>('GET_STATS');
    if (!response.handled || !response.data) return;

    const stats = response.data;
    selectTierCard(stats.tier);

    const apiInput = $('api-url-input') as HTMLInputElement;
    apiInput.value = stats.apiBaseUrl;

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
  } catch (err) {
    console.error('[Dissipate Popup] Failed to load settings:', err);
  }
}

function initSettings(): void {
  // Settings toggle
  $('settings-btn').addEventListener('click', () => {
    showSettings();
    loadSettings();
  });
  $('settings-back').addEventListener('click', showMain);

  // Tier selection
  document.querySelectorAll<HTMLDivElement>('.tier-card').forEach((card) => {
    card.addEventListener('click', async () => {
      const tier = parseInt(card.dataset['tier'] ?? '1', 10) as 1 | 2 | 3;
      selectTierCard(tier);
      updateTierPill(tier);
      await sendMessage('SET_TIER', tier);
      showToast('Tier updated');
    });
  });

  // Save API URL
  $('save-api-url').addEventListener('click', async () => {
    const input = $('api-url-input') as HTMLInputElement;
    const url = input.value.trim();
    if (!url) {
      showToast('Enter a URL');
      return;
    }
    try {
      new URL(url);
    } catch {
      showToast('Invalid URL');
      return;
    }
    await sendMessage('SET_API_BASE_URL', url);
    showToast('Saved');
  });

  // Clear data
  $('clear-data-btn').addEventListener('click', async () => {
    const btn = $('clear-data-btn') as HTMLButtonElement;
    if (btn.dataset['confirming'] === 'true') {
      btn.disabled = true;
      btn.textContent = 'Clearing...';
      try {
        await sendMessage('CLEAR_DATA');
        showToast('Data cleared');
        await loadDashboard();
      } catch {
        showToast('Failed to clear');
      }
      btn.disabled = false;
      btn.textContent = 'Clear All Local Data';
      delete btn.dataset['confirming'];
    } else {
      btn.dataset['confirming'] = 'true';
      btn.textContent = 'Confirm?';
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
  initSettings();
  await loadDashboard();
}

init();
