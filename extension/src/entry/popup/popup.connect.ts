/// <reference types="chrome"/>

/**
 * Connect / first-run view — shown when no collector id is configured yet.
 * Lets the user enroll on demand ("Connect") or jump to the dashboard, which
 * links + authenticates the extension via the setApiBaseUrl handshake.
 */

import { loadDashboard } from './popup.dashboard';
import { showToast } from './popup.toast';
import { $, sendMessage } from './popup.utils';

let dashboardUrl = '';

/** Show the connect view (and hide the dashboard/loading). */
export function showConnectView(apiBaseUrl: string, dashUrl: string): void {
  dashboardUrl = dashUrl;
  $('connect-api-base').textContent = apiBaseUrl;
  $('dashboard-loading').style.display = 'none';
  $('dashboard-content').style.display = 'none';
  $('connect-view').style.display = 'block';
}

async function connect(): Promise<void> {
  const btn = $('connect-btn') as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = 'Connecting…';
  try {
    const response = await sendMessage<{
      ok: boolean;
      value?: { data?: { collectorHash?: string | null } };
    }>('ENROLL_COLLECTOR');
    if (response.ok && response.value?.data?.collectorHash) {
      showToast('Connected');
      $('connect-view').style.display = 'none';
      await loadDashboard();
      return;
    }
    showToast('Could not connect');
  } catch (err) {
    console.error('[Dissipate Popup] Connect failed:', err);
    showToast('Could not connect');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Connect';
  }
}

/** Wire the connect + open-dashboard buttons. Call once at popup boot. */
export function initConnect(): void {
  $('connect-btn').addEventListener('click', () => {
    void connect();
  });
  $('open-dashboard-btn').addEventListener('click', () => {
    if (dashboardUrl) chrome.tabs.create({ url: dashboardUrl });
  });
}
