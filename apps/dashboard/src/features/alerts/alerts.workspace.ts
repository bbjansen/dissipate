import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const ALERTS_PANELS: PanelDefinition[] = [
  {
    id: 'alert-feed',
    title: 'Alert Feed',
    description: 'Scrollable list of alerts with acknowledge and dismiss actions',
    category: 'Feed',
    icon: 'bell',
    size: 'large',
  },
  {
    id: 'alert-stats',
    title: 'Alert Stats',
    description: 'Summary metrics by severity with 24h trend comparison',
    category: 'Overview',
    icon: 'bar-chart-3',
    size: 'small',
  },
  {
    id: 'alert-timeline',
    title: 'Severity Timeline',
    description: 'Stacked area chart of alert severity over the past 24 hours',
    category: 'Trends',
    icon: 'activity',
    size: 'medium',
  },
  {
    id: 'alert-filters',
    title: 'Filters',
    description: 'Severity, type, date range, and search controls',
    category: 'Controls',
    icon: 'filter',
    size: 'medium',
  },
  {
    id: 'alert-response',
    title: 'Response Tracker',
    description: 'Average response times from creation to acknowledgment over 7 days',
    category: 'Trends',
    icon: 'timer',
    size: 'medium',
  },
  {
    id: 'alert-geographic',
    title: 'Geographic Breakdown',
    description: 'Alert distribution by geographic region',
    category: 'Trends',
    icon: 'globe',
    size: 'medium',
  },
];

export const ALERTS_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'needs-attention',
    name: 'What needs my attention?',
    description: 'Filters, alert feed, stats and geographic context.',
    icon: 'bell-ring',
    group: 'narrative',
  },
  {
    key: 'alerts-trending',
    name: 'How are alerts trending?',
    description: 'Severity timeline with stats and geographic breakdown.',
    icon: 'trending-up',
    group: 'narrative',
  },
  {
    key: 'response-speed',
    name: 'How fast are we responding?',
    description: 'Response tracker with stats and alert feed.',
    icon: 'timer',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every alerts panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ALERTS_DEFAULT_PRESET = 'needs-attention';

export const guestPanels: string[] = [];

export function buildAlertsPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'needs-attention':
      return buildNeedsAttention(api);
    case 'alerts-trending':
      return buildAlertsTrending(api);
    case 'response-speed':
      return buildResponseSpeed(api);
    case 'all-widgets':
      return buildAllWidgets(api, ALERTS_PANELS);
    default:
      return buildNeedsAttention(api);
  }
}

function buildNeedsAttention(api: DockviewApi) {
  const feed = api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
  });
  // Filters are a narrow control rail; without the size hint dockview
  // splits evenly and starves the feed of the width it needs.
  api.addPanel({
    id: 'alert-filters',
    component: 'alert-filters',
    title: 'Filters',
    position: { referencePanel: feed, direction: 'left' },
    initialWidth: 340,
  });
  api.addPanel({
    id: 'alert-stats',
    component: 'alert-stats',
    title: 'Alert Stats',
    position: { referencePanel: feed, direction: 'right' },
    initialWidth: 360,
  });
  api.addPanel({
    id: 'alert-geographic',
    component: 'alert-geographic',
    title: 'Geographic Breakdown',
    position: { referencePanel: feed, direction: 'below' },
  });
}

function buildAlertsTrending(api: DockviewApi) {
  const timeline = api.addPanel({
    id: 'alert-timeline',
    component: 'alert-timeline',
    title: 'Severity Timeline',
  });
  const stats = api.addPanel({
    id: 'alert-stats',
    component: 'alert-stats',
    title: 'Alert Stats',
    position: { referencePanel: timeline, direction: 'below' },
  });
  api.addPanel({
    id: 'alert-geographic',
    component: 'alert-geographic',
    title: 'Geographic Breakdown',
    position: { referencePanel: stats, direction: 'right' },
  });
  api.addPanel({
    id: 'alert-response',
    component: 'alert-response',
    title: 'Response Tracker',
    position: { referencePanel: stats, direction: 'right' },
  });
  api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
    position: { referencePanel: timeline, direction: 'below' },
  });
}

function buildResponseSpeed(api: DockviewApi) {
  const response = api.addPanel({
    id: 'alert-response',
    component: 'alert-response',
    title: 'Response Tracker',
  });
  api.addPanel({
    id: 'alert-stats',
    component: 'alert-stats',
    title: 'Alert Stats',
    position: { referencePanel: response, direction: 'below' },
  });
  api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
    position: { referencePanel: response, direction: 'right' },
  });
}
