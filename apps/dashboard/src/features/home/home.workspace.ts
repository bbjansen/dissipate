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

export const HOME_PANELS: PanelDefinition[] = [
  {
    id: 'kpi-cards',
    title: 'Key Performance Indicators',
    description: 'Headline stats: observations, accounts, edges, alerts',
    category: 'Overview',
    icon: 'bar-chart-3',
    size: 'small',
  },
  {
    id: 'insights',
    title: 'Insights',
    description: 'Automated anomaly detection and trend analysis',
    category: 'Overview',
    icon: 'lightbulb',
    size: 'large',
  },
  {
    id: 'risk-matrix',
    title: 'Campaign Risk Matrix',
    description: 'Sophistication vs scale heatmap for active campaigns',
    category: 'Campaigns',
    icon: 'grid',
    size: 'medium',
  },
  {
    id: 'collector-health',
    title: 'Collector Health',
    description: 'Data source trust tiers and health status',
    category: 'Infrastructure',
    icon: 'heart-pulse',
    size: 'medium',
  },
  {
    id: 'throughput',
    title: 'Throughput',
    description: 'Observation volume over 24h with trend lines',
    category: 'Infrastructure',
    icon: 'trending-up',
    size: 'medium',
  },
  {
    id: 'score-distribution',
    title: 'Score Distribution',
    description: 'Automation score histogram across all accounts',
    category: 'Accounts',
    icon: 'pie-chart',
    size: 'medium',
  },
  {
    id: 'campaign-heatmap',
    title: 'Campaign Heatmap',
    description: 'Activity intensity over the past 7 days by hour',
    category: 'Campaigns',
    icon: 'calendar',
    size: 'medium',
  },
  {
    id: 'top-suspicious',
    title: 'Top Suspicious Accounts',
    description: 'Highest coordination scores with drilldown',
    category: 'Accounts',
    icon: 'users',
    size: 'large',
  },
  {
    id: 'recent-alerts',
    title: 'Recent Alerts',
    description: 'Live alert feed with severity indicators',
    category: 'Alerts',
    icon: 'bell-ring',
    size: 'large',
  },
  {
    id: 'personal-threat',
    title: 'Personal Threat Monitor',
    description: 'Your personal feed health and extension status',
    category: 'Personal',
    icon: 'user-check',
    size: 'large',
  },
];

export const HOME_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'threat-landscape',
    name: "What's the state of the threat landscape?",
    description: 'Headline KPIs, risk matrix, live alerts and insights.',
    icon: 'radar',
    group: 'narrative',
  },
  {
    key: 'worst-actors',
    name: 'Who are the worst actors right now?',
    description: 'Top suspicious accounts, risk matrix, score distribution.',
    icon: 'alert-triangle',
    group: 'narrative',
  },
  {
    key: 'pipeline-health',
    name: 'Is the data pipeline healthy?',
    description: 'KPIs, collector health, throughput and recent alerts.',
    icon: 'activity',
    group: 'narrative',
  },
  {
    key: 'is-my-feed-safe',
    name: 'Is my own feed safe?',
    description: 'Personal threat monitor with insights and recent alerts.',
    icon: 'user-check',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every home panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const HOME_DEFAULT_PRESET = 'threat-landscape';

export const guestPanels = [
  'kpi-cards',
  'throughput',
  'campaign-heatmap',
  'top-suspicious',
  'recent-alerts',
  'personal-threat',
];

export function buildHomePreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'threat-landscape':
      return buildThreatLandscape(api);
    case 'worst-actors':
      return buildWorstActors(api);
    case 'pipeline-health':
      return buildPipelineHealth(api);
    case 'is-my-feed-safe':
      return buildIsMyFeedSafe(api);
    case 'all-widgets':
      return buildAllWidgets(api, HOME_PANELS);
    default:
      return buildThreatLandscape(api);
  }
}

// -- Threat landscape — kpi strip top, risk + alerts middle, insights+heatmap below
function buildThreatLandscape(api: DockviewApi) {
  const risk = api.addPanel({
    id: 'risk-matrix',
    component: 'risk-matrix',
    title: 'Campaign Risk Matrix',
  });
  // The KPI strip is a single row of stat cards; without the size hint
  // dockview gives each of the three rows a third of the viewport and the
  // strip is mostly dead space.
  api.addPanel({
    id: 'kpi-cards',
    component: 'kpi-cards',
    title: 'Key Performance Indicators',
    position: { referencePanel: risk, direction: 'above' },
    initialHeight: 180,
  });
  api.addPanel({
    id: 'recent-alerts',
    component: 'recent-alerts',
    title: 'Recent Alerts',
    position: { referencePanel: risk, direction: 'right' },
  });
  const insights = api.addPanel({
    id: 'insights',
    component: 'insights',
    title: 'Insights',
    position: { referencePanel: risk, direction: 'below' },
  });
  api.addPanel({
    id: 'campaign-heatmap',
    component: 'campaign-heatmap',
    title: 'Campaign Heatmap',
    position: { referencePanel: insights, direction: 'right' },
  });
}

// -- Worst actors — top-suspicious hero, risk + score + heatmap right
function buildWorstActors(api: DockviewApi) {
  const top = api.addPanel({
    id: 'top-suspicious',
    component: 'top-suspicious',
    title: 'Top Suspicious Accounts',
  });
  const risk = api.addPanel({
    id: 'risk-matrix',
    component: 'risk-matrix',
    title: 'Campaign Risk Matrix',
    position: { referencePanel: top, direction: 'right' },
  });
  api.addPanel({
    id: 'score-distribution',
    component: 'score-distribution',
    title: 'Score Distribution',
    position: { referencePanel: risk, direction: 'below' },
  });
  api.addPanel({
    id: 'campaign-heatmap',
    component: 'campaign-heatmap',
    title: 'Campaign Heatmap',
    position: { referencePanel: top, direction: 'below' },
  });
}

// -- Pipeline health — kpi strip top, collector + throughput, alerts below
function buildPipelineHealth(api: DockviewApi) {
  const kpi = api.addPanel({
    id: 'kpi-cards',
    component: 'kpi-cards',
    title: 'Key Performance Indicators',
  });
  const collector = api.addPanel({
    id: 'collector-health',
    component: 'collector-health',
    title: 'Collector Health',
    position: { referencePanel: kpi, direction: 'below' },
  });
  api.addPanel({
    id: 'throughput',
    component: 'throughput',
    title: 'Throughput',
    position: { referencePanel: collector, direction: 'right' },
  });
  api.addPanel({
    id: 'recent-alerts',
    component: 'recent-alerts',
    title: 'Recent Alerts',
    position: { referencePanel: collector, direction: 'below' },
  });
}

// -- Is my feed safe? — personal-threat top, alerts + insights below, score-distribution right
function buildIsMyFeedSafe(api: DockviewApi) {
  const personal = api.addPanel({
    id: 'personal-threat',
    component: 'personal-threat',
    title: 'Personal Threat Monitor',
  });
  const alerts = api.addPanel({
    id: 'recent-alerts',
    component: 'recent-alerts',
    title: 'Recent Alerts',
    position: { referencePanel: personal, direction: 'below' },
  });
  api.addPanel({
    id: 'insights',
    component: 'insights',
    title: 'Insights',
    position: { referencePanel: alerts, direction: 'right' },
  });
  api.addPanel({
    id: 'score-distribution',
    component: 'score-distribution',
    title: 'Score Distribution',
    position: { referencePanel: alerts, direction: 'right' },
  });
}
