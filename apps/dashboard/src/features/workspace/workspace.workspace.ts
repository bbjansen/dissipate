// Workspace config: primarily declarative panel + preset data. Dockview-API
// preset builders are thin imperative addPanel() shims kept inline to keep
// the layout intent visible alongside the data it operates on.
/* eslint-disable max-lines */
import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';

// ---------------------------------------------------------------------------
// Import panel definitions from every feature workspace
// ---------------------------------------------------------------------------

import { HOME_PANELS } from '@/features/home/home.workspace';
import { ACCOUNTS_PANELS } from '@/features/accounts/accounts.workspace';
import { CAMPAIGNS_PANELS } from '@/features/campaigns/campaigns.workspace';
import { ENTITIES_PANELS } from '@/features/entities/entities.workspace';
import { ALERTS_PANELS } from '@/features/alerts/alerts.workspace';
import { NETWORK_PANELS } from '@/features/network/network.workspace';
import { ACTIVITY_PANELS } from '@/features/activity/activity.workspace';
import { AUDIT_PANELS } from '@/features/audit/audit.workspace';
import { INVESTIGATIONS_LIST_PANELS } from '@/features/investigations/investigations-list.workspace';
import { INVESTIGATION_DETAIL_PANELS } from '@/features/investigations/investigation-detail.workspace';
import { ACCOUNT_DETAIL_PANELS } from '@/features/accounts/account-detail.workspace';
import { CAMPAIGN_DETAIL_PANELS } from '@/features/campaigns/campaign-detail.workspace';
import { ENTITY_DETAIL_PANELS } from '@/features/entities/entity-detail.workspace';

// ---------------------------------------------------------------------------
// Workspace-native panels
// ---------------------------------------------------------------------------

const NATIVE_PANELS: PanelDefinition[] = [
  {
    id: 'saved-views',
    title: 'Saved Views',
    description: 'Filter configurations saved from investigation pages',
    category: 'Investigation',
    icon: 'bookmark',
    size: 'large',
  },
  {
    id: 'bookmarked-campaigns',
    title: 'Bookmarked Campaigns',
    description: 'Campaigns flagged for follow-up investigation',
    category: 'Investigation',
    icon: 'star',
    size: 'large',
  },
  {
    id: 'keyboard-shortcuts',
    title: 'Keyboard Shortcuts',
    description: 'Quick reference for navigation and actions',
    category: 'Reference',
    icon: 'keyboard',
    size: 'medium',
  },
  {
    id: 'layout-profiles',
    title: 'Layout Profiles',
    description: 'Manage saved panel layouts across all pages',
    category: 'Configuration',
    icon: 'layout-grid',
    size: 'medium',
  },
];

// ---------------------------------------------------------------------------
// Re-categorize imported panels for the universal workspace catalog
// ---------------------------------------------------------------------------

function recategorize(panels: PanelDefinition[], category: string): PanelDefinition[] {
  return panels.map((p) => ({ ...p, category }));
}

// Drop entries whose `id` has already been seen. Preserves the first
// occurrence so the spread order below determines which feature's title/
// description/icon wins for cross-feature duplicates.
function dedupeById<T extends { id: string }>(arr: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of arr) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

export const WORKSPACE_PANELS: PanelDefinition[] = dedupeById([
  ...recategorize(HOME_PANELS, 'Overview'),
  ...recategorize(ACTIVITY_PANELS, 'Intelligence'),
  ...recategorize(CAMPAIGNS_PANELS, 'Campaigns'),
  ...recategorize(ACCOUNTS_PANELS, 'Accounts'),
  ...recategorize(ENTITIES_PANELS, 'Entities'),
  ...recategorize(ALERTS_PANELS, 'Alerts'),
  ...recategorize(NETWORK_PANELS, 'Network'),
  ...recategorize(AUDIT_PANELS, 'Audit'),
  ...recategorize(INVESTIGATIONS_LIST_PANELS, 'Investigations'),
  ...recategorize(INVESTIGATION_DETAIL_PANELS, 'Investigations'),
  ...recategorize(ACCOUNT_DETAIL_PANELS, 'Account Detail'),
  ...recategorize(CAMPAIGN_DETAIL_PANELS, 'Campaign Detail'),
  ...recategorize(ENTITY_DETAIL_PANELS, 'Entity Detail'),
  ...NATIVE_PANELS,
]);

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const WORKSPACE_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'default',
    name: 'Default',
    description: 'Saved views and bookmarks side by side',
    icon: 'layout-grid',
    group: 'narrative',
  },
  {
    key: 'reference',
    name: 'Reference',
    description: 'Shortcuts and profiles for setup',
    icon: 'book-open',
    group: 'narrative',
  },
  {
    key: 'analysis',
    name: 'Analysis',
    description: 'KPI cards, throughput, top suspicious accounts, and activity feed',
    icon: 'chart-pie',
    group: 'narrative',
  },
  {
    key: 'monitoring',
    name: 'Monitoring',
    description: 'Threat map, pipeline kanban, alert feed, and recent alerts',
    icon: 'activity',
    group: 'narrative',
  },
  {
    key: 'investigation',
    name: 'Investigation',
    description: 'Entity graph, network graph, campaign list, and activity feed',
    icon: 'search',
    group: 'narrative',
  },
];

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildWorkspacePreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'reference':
      return buildReference(api);
    case 'analysis':
      return buildAnalysis(api);
    case 'monitoring':
      return buildMonitoring(api);
    case 'investigation':
      return buildInvestigation(api);
    default:
      return buildDefault(api);
  }
}

function buildDefault(api: DockviewApi) {
  const views = api.addPanel({
    id: 'saved-views',
    component: 'saved-views',
    title: 'Saved Views',
  });
  api.addPanel({
    id: 'bookmarked-campaigns',
    component: 'bookmarked-campaigns',
    title: 'Bookmarked Campaigns',
    position: { referencePanel: views, direction: 'right' },
  });
  api.addPanel({
    id: 'keyboard-shortcuts',
    component: 'keyboard-shortcuts',
    title: 'Keyboard Shortcuts',
    position: { referencePanel: views, direction: 'below' },
  });
  api.addPanel({
    id: 'layout-profiles',
    component: 'layout-profiles',
    title: 'Layout Profiles',
    position: { referencePanel: views, direction: 'within' },
    inactive: true,
  });
}

function buildReference(api: DockviewApi) {
  const shortcuts = api.addPanel({
    id: 'keyboard-shortcuts',
    component: 'keyboard-shortcuts',
    title: 'Keyboard Shortcuts',
  });
  api.addPanel({
    id: 'layout-profiles',
    component: 'layout-profiles',
    title: 'Layout Profiles',
    position: { referencePanel: shortcuts, direction: 'right' },
  });
  api.addPanel({
    id: 'saved-views',
    component: 'saved-views',
    title: 'Saved Views',
    position: { referencePanel: shortcuts, direction: 'below' },
  });
}

// -- Analysis: KPI cards + throughput + top suspicious + activity feed
function buildAnalysis(api: DockviewApi) {
  const kpi = api.addPanel({
    id: 'kpi-cards',
    component: 'kpi-cards',
    title: 'Key Performance Indicators',
  });
  api.addPanel({
    id: 'throughput',
    component: 'throughput',
    title: 'Throughput',
    position: { referencePanel: kpi, direction: 'right' },
  });
  const topSuspicious = api.addPanel({
    id: 'top-suspicious',
    component: 'top-suspicious',
    title: 'Top Suspicious Accounts',
    position: { referencePanel: kpi, direction: 'below' },
  });
  api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
    position: { referencePanel: topSuspicious, direction: 'right' },
  });
}

// -- Monitoring: threat map + pipeline kanban + alert feed + recent alerts
function buildMonitoring(api: DockviewApi) {
  const threatMap = api.addPanel({
    id: 'threat-map',
    component: 'threat-map',
    title: 'Threat Map',
  });
  api.addPanel({
    id: 'pipeline-kanban',
    component: 'pipeline-kanban',
    title: 'Analysis Pipeline',
    position: { referencePanel: threatMap, direction: 'right' },
  });
  const alertFeed = api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
    position: { referencePanel: threatMap, direction: 'below' },
  });
  api.addPanel({
    id: 'recent-alerts',
    component: 'recent-alerts',
    title: 'Recent Alerts',
    position: { referencePanel: alertFeed, direction: 'right' },
  });
}

// -- Investigation: entity graph + network graph + campaign list + activity feed
function buildInvestigation(api: DockviewApi) {
  const entityGraph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Entity Graph',
  });
  api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
    position: { referencePanel: entityGraph, direction: 'right' },
  });
  const campaignList = api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: entityGraph, direction: 'below' },
  });
  api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
    position: { referencePanel: campaignList, direction: 'right' },
  });
}
