/// <reference types="chrome"/>

import type { ShieldSeverity } from '../../shared/types/shield.types';
import { flaggedAccountsStore } from '../../storage/kv/namespaces/shield-cache.kv';
import {
  overlayEnabledStore,
  overlayMinSeverityStore,
} from '../../storage/kv/namespaces/tier-state.kv';

import { LOG_PREFIX } from './init.constants';
import { processProfilePage, removeAllOverlays, scanVisibleArticles } from './shield-dom-scanner';
import { startObserver, stopObserver, watchNavigation } from './shield-observer';

// Overlay state — mutated by settings change listeners; getters bridge into
// the observer module so it always reads the current values.
let overlayEnabled = true;
let overlayMinSeverity: ShieldSeverity = 'low';

function isEnabled(): boolean {
  return overlayEnabled;
}
function getMinSeverity(): ShieldSeverity {
  return overlayMinSeverity;
}

async function loadOverlaySettings(): Promise<void> {
  const [storedEnabled, storedSeverity] = await Promise.all([
    overlayEnabledStore.get(),
    overlayMinSeverityStore.get(),
  ]);
  overlayEnabled = storedEnabled !== false && storedEnabled !== null ? storedEnabled : true;
  const valid: ShieldSeverity[] = ['low', 'medium', 'high', 'critical'];
  const severity = storedSeverity as ShieldSeverity | null;
  overlayMinSeverity = severity !== null && valid.includes(severity) ? severity : 'low';
}

function watchCacheAndSettingsUpdates(): void {
  flaggedAccountsStore.onChange(() => {
    console.log(LOG_PREFIX, 'Flagged accounts cache updated — re-scanning');
    removeAllOverlays();
    if (overlayEnabled) {
      scanVisibleArticles(overlayMinSeverity);
      processProfilePage(overlayMinSeverity);
    }
  });

  overlayEnabledStore.onChange((next) => {
    overlayEnabled = next !== false && next !== null ? next : true;
    console.log(LOG_PREFIX, 'Overlay', overlayEnabled ? 'enabled' : 'disabled');

    if (!overlayEnabled) {
      stopObserver();
      removeAllOverlays();
    } else {
      startObserver({ isEnabled, getMinSeverity });
      processProfilePage(overlayMinSeverity);
    }
  });

  overlayMinSeverityStore.onChange((next) => {
    const valid: ShieldSeverity[] = ['low', 'medium', 'high', 'critical'];
    const severity = next as ShieldSeverity | null;
    overlayMinSeverity = severity !== null && valid.includes(severity) ? severity : 'low';
    console.log(LOG_PREFIX, 'Min severity set to', overlayMinSeverity);

    removeAllOverlays();
    if (overlayEnabled) {
      scanVisibleArticles(overlayMinSeverity);
      processProfilePage(overlayMinSeverity);
    }
  });
}

export function initShieldOverlay(): void {
  console.log(LOG_PREFIX, 'Initializing');

  loadOverlaySettings().then(() => {
    console.log(
      LOG_PREFIX,
      'Settings loaded: enabled =',
      overlayEnabled,
      ', minSeverity =',
      overlayMinSeverity
    );
    if (overlayEnabled) {
      startObserver({ isEnabled, getMinSeverity });
      processProfilePage(overlayMinSeverity);
    }
    watchNavigation();
    watchCacheAndSettingsUpdates();
  });
}
