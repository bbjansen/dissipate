/// <reference types="chrome"/>

/**
 * Settings view — tier selector, API URL editor, debug toggle, clear-data.
 */

import type { ExtensionStats } from '../../modules/diagnostics/types';

import { loadDashboard } from './popup.dashboard';
import { fetchDebugStats, renderDebugPanel } from './popup.debug-panel';
import { updateTierPill } from './popup.tier-pill';
import { showToast } from './popup.toast';
import { $, sendMessage } from './popup.utils';

function selectTierCard(tier: number): void {
  document.querySelectorAll('.tier-card').forEach((card) => {
    card.classList.toggle('selected', card.id === `tier-${tier}`);
  });
}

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

async function loadSettings(): Promise<void> {
  try {
    const response = await sendMessage<{
      ok: boolean;
      value?: { data?: ExtensionStats };
    }>('GET_STATS');
    if (!response.ok || !response.value?.data) return;

    const stats = response.value.data;
    selectTierCard(stats.tier);

    const apiInput = $('api-url-input') as HTMLInputElement;
    apiInput.value = stats.apiBaseUrl;

    const hashDisplay = $('collector-hash-display');
    if (stats.collectorHash) {
      const hash = stats.collectorHash;
      hashDisplay.textContent =
        hash.length > 20 ? `${hash.slice(0, 10)}...${hash.slice(-10)}` : hash;
      hashDisplay.title = hash;
    } else {
      hashDisplay.textContent = 'Not configured';
    }

    // Debug toggle state
    ($('debug-toggle') as HTMLInputElement).checked = stats.debug;
    renderDebugPanel(stats.debugStats);
  } catch (err) {
    console.error('[Dissipate Popup] Failed to load settings:', err);
  }
}

function bindTierCards(): void {
  document.querySelectorAll<HTMLDivElement>('.tier-card').forEach((card) => {
    card.addEventListener('click', async () => {
      const tier = parseInt(card.dataset['tier'] ?? '1', 10) as 1 | 2 | 3;
      selectTierCard(tier);
      updateTierPill(tier);
      try {
        await sendMessage('SET_TIER', tier);
        showToast('Tier updated');
      } catch (err) {
        console.error('[Dissipate Popup] Failed to set tier:', err);
        showToast('Failed to update tier');
      }
    });
  });
}

function bindApiUrlForm(): void {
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
    try {
      await sendMessage('SET_API_BASE_URL', url);
      showToast('Saved');
    } catch (err) {
      console.error('[Dissipate Popup] Failed to save API URL:', err);
      showToast('Failed to save');
    }
  });
}

function bindDebugToggle(): void {
  $('debug-toggle').addEventListener('change', async () => {
    const enabled = ($('debug-toggle') as HTMLInputElement).checked;
    try {
      await sendMessage('SET_DEBUG_MODE', enabled);
      renderDebugPanel(enabled ? await fetchDebugStats() : null);
      showToast(enabled ? 'Debug on' : 'Debug off');
    } catch (err) {
      console.error('[Dissipate Popup] Failed to toggle debug:', err);
      showToast('Failed to toggle debug');
    }
  });
}

function bindClearDataButton(): void {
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

export function initSettings(): void {
  $('settings-btn').addEventListener('click', () => {
    showSettings();
    loadSettings();
  });
  $('settings-back').addEventListener('click', showMain);

  bindTierCards();
  bindApiUrlForm();
  bindDebugToggle();
  bindClearDataButton();
}
