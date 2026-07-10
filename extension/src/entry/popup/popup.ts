/// <reference types="chrome"/>

/**
 * Popup entry point — referenced by manifest.json `action.default_popup`.
 *
 * Decomposition:
 *   - popup.constants   — platform label tables
 *   - popup.utils       — $, sendMessage, format helpers
 *   - popup.toast       — auto-dismiss notification
 *   - popup.tier-pill   — tier badge writer
 *   - popup.dashboard   — main view (stats, alert, platforms, sync)
 *   - popup.debug-panel — diagnostics rows
 *   - popup.settings    — tier / API / debug / clear-data bindings
 *   - popup (this)      — boot
 */

import { initConnect } from './popup.connect';
import { loadDashboard } from './popup.dashboard';
import { initSettings } from './popup.settings';

async function init(): Promise<void> {
  initSettings();
  initConnect();
  await loadDashboard();
}

init();
