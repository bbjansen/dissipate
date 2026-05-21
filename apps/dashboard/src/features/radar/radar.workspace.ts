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
    id: 'radar-network-health',
    title: 'Network Health',
    description: 'Health score gauge for your X network based on flagged accounts',
    category: 'Monitoring',
    icon: 'M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5',
  },
  {
    id: 'radar-quarantine',
    title: 'Quarantine',
    description: 'Flagged accounts sorted by severity with automation and coordination scores',
    category: 'Monitoring',
    icon: 'M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z',
  },
  {
    id: 'radar-scan-status',
    title: 'Scan Status',
    description: 'Current scan state with progress, coverage, and scan-now controls',
    category: 'Monitoring',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
  {
    id: 'radar-scan-history',
    title: 'Scan History',
    description: 'Historical log of past scans with accounts scanned, threats found, and duration',
    category: 'Analysis',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  },
];

export const RADAR_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'overview',
    name: 'Overview',
    description: 'Summary, watchlists, and alert feed',
    icon: 'M9.348 14.652a3.75 3.75 0 010-5.304m5.304 0a3.75 3.75 0 010 5.304m-7.425 2.121a6.75 6.75 0 010-9.546m9.546 0a6.75 6.75 0 010 9.546M5.106 18.894c-3.808-3.808-3.808-9.98 0-13.788m13.788 0c3.808 3.808 3.808 9.98 0 13.788M12 12h.008v.008H12V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  },
  {
    key: 'analyst',
    name: 'Analyst',
    description: 'All panels including trend chart',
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
  // Top row: Summary full width
  const summary = api.addPanel({
    id: 'radar-summary', component: 'radar-summary', title: 'Radar Summary',
  });

  // Middle row: Watchlists (50%) + Alert Feed (50%)
  const watchlists = api.addPanel({
    id: 'radar-watchlists', component: 'radar-watchlists', title: 'Watchlists',
    position: { referencePanel: summary, direction: 'below' },
  });
  api.addPanel({
    id: 'radar-alerts', component: 'radar-alerts', title: 'Radar Alert Feed',
    position: { referencePanel: watchlists, direction: 'right' },
  });
}

function buildAnalyst(api: DockviewApi) {
  // Top row: Summary + Alert Feed
  const summary = api.addPanel({
    id: 'radar-summary', component: 'radar-summary', title: 'Radar Summary',
  });
  api.addPanel({
    id: 'radar-alerts', component: 'radar-alerts', title: 'Radar Alert Feed',
    position: { referencePanel: summary, direction: 'right' },
  });

  // Bottom row: Watchlists + Trend Chart
  const watchlists = api.addPanel({
    id: 'radar-watchlists', component: 'radar-watchlists', title: 'Watchlists',
    position: { referencePanel: summary, direction: 'below' },
  });
  api.addPanel({
    id: 'radar-trends', component: 'radar-trends', title: 'Trend Chart',
    position: { referencePanel: watchlists, direction: 'right' },
  });
}
