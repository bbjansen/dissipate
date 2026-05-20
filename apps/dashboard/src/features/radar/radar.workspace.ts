import type { DockviewApi } from 'dockview-react';
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace';

export const RADAR_PANELS: PanelDefinition[] = [
  {
    id: 'radar-summary',
    title: 'Radar Summary',
    description: 'Active watchlists, events today, top-spiking items',
    category: 'Overview',
    icon: 'M9.348 14.652a3.75 3.75 0 010-5.304m5.304 0a3.75 3.75 0 010 5.304m-7.425 2.121a6.75 6.75 0 010-9.546m9.546 0a6.75 6.75 0 010 9.546M5.106 18.894c-3.808-3.808-3.808-9.98 0-13.788m13.788 0c3.808 3.808 3.808 9.98 0 13.788M12 12h.008v.008H12V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  },
  {
    id: 'radar-watchlists',
    title: 'Watchlists',
    description: 'Manage tracked hashtags, keywords, and accounts',
    category: 'Configuration',
    icon: 'M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z',
  },
  {
    id: 'radar-alerts',
    title: 'Radar Alert Feed',
    description: 'Real-time feed of radar events with severity badges',
    category: 'Monitoring',
    icon: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
  },
  {
    id: 'radar-trends',
    title: 'Trend Chart',
    description: 'Volume and sentiment time series for selected watchlist item',
    category: 'Analysis',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'radar-scan-status',
    title: 'Scan Status',
    description: 'Current scan progress, last scan time, and trigger new scans',
    category: 'Scanner',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
  {
    id: 'radar-quarantine',
    title: 'Quarantine',
    description: 'Flagged accounts sorted by severity with automation and coordination scores',
    category: 'Scanner',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z',
  },
  {
    id: 'radar-network-health',
    title: 'Network Health',
    description: 'Overall health score gauge with follower, following, and flagged counts',
    category: 'Scanner',
    icon: 'M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z',
  },
  {
    id: 'radar-scan-history',
    title: 'Scan History',
    description: 'Past scan results with accounts scanned, threats found, and duration',
    category: 'Scanner',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
];

export const RADAR_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'overview',
    name: 'Overview',
    description: 'Scanner-focused layout with scan status, health, quarantine, and history',
    icon: 'M9.348 14.652a3.75 3.75 0 010-5.304m5.304 0a3.75 3.75 0 010 5.304m-7.425 2.121a6.75 6.75 0 010-9.546m9.546 0a6.75 6.75 0 010 9.546M5.106 18.894c-3.808-3.808-3.808-9.98 0-13.788m13.788 0c3.808 3.808 3.808 9.98 0 13.788M12 12h.008v.008H12V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  },
  {
    key: 'analyst',
    name: 'Analyst',
    description: 'All panels in a dense layout',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
];

export function buildRadarPreset(api: DockviewApi, key: string): void {
  switch (key) {
    case 'overview': return buildOverview(api);
    case 'analyst': return buildAnalyst(api);
    default: return buildOverview(api);
  }
}

function buildOverview(api: DockviewApi) {
  // Top row: Scan Status (wide) + Network Health (narrow)
  const scanStatus = api.addPanel({
    id: 'radar-scan-status', component: 'radar-scan-status', title: 'Scan Status',
  });
  api.addPanel({
    id: 'radar-network-health', component: 'radar-network-health', title: 'Network Health',
    position: { referencePanel: scanStatus, direction: 'right' },
  });

  // Middle row: Quarantine (full width)
  const quarantine = api.addPanel({
    id: 'radar-quarantine', component: 'radar-quarantine', title: 'Quarantine',
    position: { referencePanel: scanStatus, direction: 'below' },
  });

  // Bottom row: Scan History (left) + Alert Feed (right)
  const scanHistory = api.addPanel({
    id: 'radar-scan-history', component: 'radar-scan-history', title: 'Scan History',
    position: { referencePanel: quarantine, direction: 'below' },
  });
  api.addPanel({
    id: 'radar-alerts', component: 'radar-alerts', title: 'Radar Alert Feed',
    position: { referencePanel: scanHistory, direction: 'right' },
  });
}

function buildAnalyst(api: DockviewApi) {
  // Top row: Scan Status + Summary + Network Health
  const scanStatus = api.addPanel({
    id: 'radar-scan-status', component: 'radar-scan-status', title: 'Scan Status',
  });
  const summary = api.addPanel({
    id: 'radar-summary', component: 'radar-summary', title: 'Radar Summary',
    position: { referencePanel: scanStatus, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-network-health', component: 'radar-network-health', title: 'Network Health',
    position: { referencePanel: summary, direction: 'right' },
  });

  // Middle row: Quarantine + Alert Feed
  const quarantine = api.addPanel({
    id: 'radar-quarantine', component: 'radar-quarantine', title: 'Quarantine',
    position: { referencePanel: scanStatus, direction: 'below' },
  });
  api.addPanel({
    id: 'radar-alerts', component: 'radar-alerts', title: 'Radar Alert Feed',
    position: { referencePanel: quarantine, direction: 'right' },
  });

  // Bottom row: Watchlists + Scan History + Trend Chart
  const watchlists = api.addPanel({
    id: 'radar-watchlists', component: 'radar-watchlists', title: 'Watchlists',
    position: { referencePanel: quarantine, direction: 'below' },
  });
  const scanHistory = api.addPanel({
    id: 'radar-scan-history', component: 'radar-scan-history', title: 'Scan History',
    position: { referencePanel: watchlists, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-trends', component: 'radar-trends', title: 'Trend Chart',
    position: { referencePanel: scanHistory, direction: 'right' },
  });
}
