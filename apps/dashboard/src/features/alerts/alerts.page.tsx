/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useCallback } from 'react';
import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { alertPanelComponents } from './panels';
import {
  ALERTS_PANELS,
  ALERTS_PRESETS,
  ALERTS_DEFAULT_PRESET,
  buildAlertsPreset,
} from './alerts.workspace';
import { useAlertFilters } from './alert-filter-context';
import { exportToCsv } from '@/shared/utils/export';

const config: WorkspaceConfig = {
  pageId: 'alerts',
  title: 'Alert Center',
  subtitle: 'Real-time threat alerts and response tracking',
  components: alertPanelComponents as any,
  panels: ALERTS_PANELS,
  presets: ALERTS_PRESETS,
  buildPreset: buildAlertsPreset,
  defaultPreset: ALERTS_DEFAULT_PRESET,
};

function AlertLiveIndicator() {
  const { dataUpdatedAt } = useAlertFilters();
  if (!dataUpdatedAt) return null;
  const ago = Math.round((Date.now() - dataUpdatedAt) / 1000);
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-content-muted">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
      </span>
      {ago < 60 ? 'Live' : `${ago}s ago`}
    </div>
  );
}

function AlertExportButton() {
  const { displayedAlerts, isLoading } = useAlertFilters();

  const handleExport = useCallback(() => {
    const headers = ['ID', 'Type', 'Severity', 'Title', 'Created', 'Acknowledged', 'Dismissed'];
    const rows = displayedAlerts.map((a: any) => [
      a.alert_id,
      a.type,
      a.severity,
      a.title,
      a.created_at,
      a.acknowledged_at ?? '',
      a.dismissed_at ?? '',
    ]);
    exportToCsv('alerts.csv', headers, rows);
  }, [displayedAlerts]);

  if (isLoading || displayedAlerts.length === 0) return null;

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1 rounded border border-border bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
    >
      <svg
        className="h-3 w-3"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
        />
      </svg>
      Export
    </button>
  );
}

export function AlertsPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<AlertLiveIndicator />}
      actions={<AlertExportButton />}
    />
  );
}
