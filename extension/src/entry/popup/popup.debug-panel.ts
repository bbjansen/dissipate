/// <reference types="chrome"/>

/**
 * Debug panel — renders the diagnostics blob (HMAC key, DB rows, etc.) below
 * the dashboard. Hidden when debug mode is off.
 */

import type { DebugStats } from '../../modules/diagnostics/types';

import { $, formatBytes, formatNumber, sendMessage } from './popup.utils';

export async function fetchDebugStats(): Promise<DebugStats | null> {
  try {
    // Delegate to the diagnostics module via the messaging router.
    const response = await sendMessage<{
      ok: boolean;
      value?: { data?: DebugStats };
      error?: { message: string };
    }>('GET_DEBUG_STATS');
    if (!response.ok || !response.value?.data) return null;
    return response.value.data;
  } catch {
    return null;
  }
}

export function renderDebugPanel(stats: DebugStats | null): void {
  const panel = $('debug-panel');
  const rowsEl = $('debug-rows');

  if (!stats) {
    panel.classList.remove('visible');
    rowsEl.textContent = '';
    return;
  }

  panel.classList.add('visible');
  rowsEl.textContent = '';

  for (const row of buildRows(stats)) {
    rowsEl.appendChild(buildRowEl(row));
  }

  if (stats.lastUploadError) {
    const errDiv = document.createElement('div');
    errDiv.className = 'debug-error';
    errDiv.textContent = stats.lastUploadError;
    rowsEl.appendChild(errDiv);
  }
}

interface DebugRow {
  key: string;
  value: string;
  cls?: string;
}

function buildRows(stats: DebugStats): DebugRow[] {
  const duplicateRow: DebugRow =
    stats.duplicateObservations > 0
      ? { key: 'Duplicate Obs', value: formatNumber(stats.duplicateObservations), cls: 'warn' }
      : { key: 'Duplicate Obs', value: formatNumber(stats.duplicateObservations) };

  return [
    {
      key: 'HMAC Key',
      value: stats.hmacKeyPresent ? 'Present' : 'Missing',
      cls: stats.hmacKeyPresent ? 'ok' : 'err',
    },
    { key: 'Unique Authors', value: formatNumber(stats.uniqueAuthors) },
    duplicateRow,
    { key: 'DB Rows', value: formatNumber(stats.dbSizeRows) },
    { key: 'Storage', value: formatBytes(stats.storageBytes) },
    { key: 'API URL', value: stats.apiBaseUrl },
    {
      key: 'Collector Hash',
      value: stats.collectorHashFull ? 'Set' : 'Not set',
      cls: stats.collectorHashFull ? 'ok' : 'warn',
    },
  ];
}

function buildRowEl(row: DebugRow): HTMLDivElement {
  const div = document.createElement('div');
  div.className = 'debug-row';

  const keySpan = document.createElement('span');
  keySpan.className = 'debug-key';
  keySpan.textContent = row.key;

  const valSpan = document.createElement('span');
  valSpan.className = `debug-val${row.cls ? ` ${row.cls}` : ''}`;
  valSpan.textContent = row.value;

  div.appendChild(keySpan);
  div.appendChild(valSpan);
  return div;
}
