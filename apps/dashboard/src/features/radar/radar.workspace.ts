// Workspace config: primarily declarative panel + preset data. Dockview-API
// preset builders are thin imperative addPanel() shims kept inline to keep
// the layout intent visible alongside the data it operates on.
/* eslint-disable max-lines */
import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const RADAR_PANELS: PanelDefinition[] = [
  {
    id: 'radar-summary',
    title: 'Radar Summary',
    description: 'Active watchlists, events today, top-spiking items',
    category: 'Overview',
    icon: 'bar-chart-3',
    size: 'medium',
  },
  {
    id: 'radar-watchlists',
    title: 'Watchlists',
    description: 'Manage tracked hashtags, keywords, and accounts',
    category: 'Controls',
    icon: 'eye',
    size: 'medium',
  },
  {
    id: 'radar-alerts',
    title: 'Radar Alert Feed',
    description: 'Real-time feed of radar events with severity badges',
    category: 'Feed',
    icon: 'bell-ring',
    size: 'medium',
  },
  {
    id: 'radar-trends',
    title: 'Trend Chart',
    description: 'Volume and sentiment time series for selected watchlist item',
    category: 'Trends',
    icon: 'trending-up',
    size: 'large',
  },
  {
    id: 'radar-network-health',
    title: 'Network Health',
    description: 'Health score gauge for your X network based on flagged accounts',
    category: 'Personal',
    icon: 'heart-pulse',
    size: 'medium',
  },
  {
    id: 'radar-quarantine',
    title: 'Quarantine',
    description: 'Flagged accounts sorted by severity with automation and coordination scores',
    category: 'Personal',
    icon: 'shield-x',
    size: 'large',
  },
  {
    id: 'radar-scan-status',
    title: 'Scan Status',
    description: 'Current scan state with progress, coverage, and scan-now controls',
    category: 'Personal',
    icon: 'play-circle',
    size: 'small',
  },
  {
    id: 'radar-scan-history',
    title: 'Scan History',
    description: 'Historical log of past scans with accounts scanned, threats found, and duration',
    category: 'Personal',
    icon: 'history',
    size: 'large',
  },
];

export const RADAR_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'whats-spiking',
    name: "What's spiking?",
    description: 'Summary header with trends, alerts and watchlists.',
    icon: 'flame',
    group: 'narrative',
  },
  {
    key: 'network-healthy',
    name: 'Is my network healthy?',
    description: 'Health gauge with quarantine, scan status and summary.',
    icon: 'heart-pulse',
    group: 'narrative',
  },
  {
    key: 'what-watching',
    name: 'What am I watching?',
    description: 'Watchlists with trends and alerts side by side.',
    icon: 'eye',
    group: 'narrative',
  },
  {
    key: 'scan-status',
    name: 'Scan status',
    description: 'Scan status, summary, network health and scan history.',
    icon: 'play-circle',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every radar panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const RADAR_DEFAULT_PRESET = 'whats-spiking';

export const guestPanels: string[] = [];

export function buildRadarPreset(api: DockviewApi, key: string): void {
  switch (key) {
    case 'whats-spiking':
      return buildWhatsSpiking(api);
    case 'network-healthy':
      return buildNetworkHealthy(api);
    case 'what-watching':
      return buildWhatWatching(api);
    case 'scan-status':
      return buildScanStatus(api);
    case 'all-widgets':
      return buildAllWidgets(api, RADAR_PANELS);
    default:
      return buildWhatsSpiking(api);
  }
}

function buildWhatsSpiking(api: DockviewApi) {
  const summary = api.addPanel({
    id: 'radar-summary',
    component: 'radar-summary',
    title: 'Radar Summary',
  });
  const trends = api.addPanel({
    id: 'radar-trends',
    component: 'radar-trends',
    title: 'Trend Chart',
    position: { referencePanel: summary, direction: 'below' },
  });
  api.addPanel({
    id: 'radar-alerts',
    component: 'radar-alerts',
    title: 'Radar Alert Feed',
    position: { referencePanel: trends, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-watchlists',
    component: 'radar-watchlists',
    title: 'Watchlists',
    position: { referencePanel: trends, direction: 'right' },
  });
}

function buildNetworkHealthy(api: DockviewApi) {
  const health = api.addPanel({
    id: 'radar-network-health',
    component: 'radar-network-health',
    title: 'Network Health',
  });
  const summary = api.addPanel({
    id: 'radar-summary',
    component: 'radar-summary',
    title: 'Radar Summary',
    position: { referencePanel: health, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-scan-status',
    component: 'radar-scan-status',
    title: 'Scan Status',
    position: { referencePanel: summary, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-quarantine',
    component: 'radar-quarantine',
    title: 'Quarantine',
    position: { referencePanel: health, direction: 'below' },
  });
}

function buildWhatWatching(api: DockviewApi) {
  const watchlists = api.addPanel({
    id: 'radar-watchlists',
    component: 'radar-watchlists',
    title: 'Watchlists',
  });
  const trends = api.addPanel({
    id: 'radar-trends',
    component: 'radar-trends',
    title: 'Trend Chart',
    position: { referencePanel: watchlists, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-alerts',
    component: 'radar-alerts',
    title: 'Radar Alert Feed',
    position: { referencePanel: trends, direction: 'below' },
  });
}

function buildScanStatus(api: DockviewApi) {
  const scan = api.addPanel({
    id: 'radar-scan-status',
    component: 'radar-scan-status',
    title: 'Scan Status',
  });
  const summary = api.addPanel({
    id: 'radar-summary',
    component: 'radar-summary',
    title: 'Radar Summary',
    position: { referencePanel: scan, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-network-health',
    component: 'radar-network-health',
    title: 'Network Health',
    position: { referencePanel: summary, direction: 'right' },
  });
  api.addPanel({
    id: 'radar-scan-history',
    component: 'radar-scan-history',
    title: 'Scan History',
    position: { referencePanel: scan, direction: 'below' },
  });
}
