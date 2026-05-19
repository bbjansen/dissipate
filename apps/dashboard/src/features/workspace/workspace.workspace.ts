import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Import panel definitions from every feature workspace
// ---------------------------------------------------------------------------

import { HOME_PANELS } from '@/features/home/home.workspace'
import { ACCOUNTS_PANELS } from '@/features/accounts/accounts.workspace'
import { CAMPAIGNS_PANELS } from '@/features/campaigns/campaigns.workspace'
import { ENTITIES_PANELS } from '@/features/entities/entities.workspace'
import { ALERTS_PANELS } from '@/features/alerts/alerts.workspace'
import { NETWORK_PANELS } from '@/features/network/network.workspace'
import { ACTIVITY_PANELS } from '@/features/activity/activity.workspace'
import { AUDIT_PANELS } from '@/features/audit/audit.workspace'
import { INVESTIGATIONS_LIST_PANELS } from '@/features/investigations/investigations-list.workspace'
import { INVESTIGATION_DETAIL_PANELS } from '@/features/investigations/investigation-detail.workspace'
import { ACCOUNT_DETAIL_PANELS } from '@/features/accounts/account-detail.workspace'
import { CAMPAIGN_DETAIL_PANELS } from '@/features/campaigns/campaign-detail.workspace'
import { ENTITY_DETAIL_PANELS } from '@/features/entities/entity-detail.workspace'

// ---------------------------------------------------------------------------
// Workspace-native panels
// ---------------------------------------------------------------------------

const NATIVE_PANELS: PanelDefinition[] = [
  {
    id: 'saved-views',
    title: 'Saved Views',
    description: 'Filter configurations saved from investigation pages',
    category: 'Investigation',
    icon: 'M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z',
  },
  {
    id: 'bookmarked-campaigns',
    title: 'Bookmarked Campaigns',
    description: 'Campaigns flagged for follow-up investigation',
    category: 'Investigation',
    icon: 'M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z',
  },
  {
    id: 'keyboard-shortcuts',
    title: 'Keyboard Shortcuts',
    description: 'Quick reference for navigation and actions',
    category: 'Reference',
    icon: 'M6.75 7.5l3 2.25-3 2.25m4.5 0h3m-9 8.25h13.5A2.25 2.25 0 0021 18V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v12a2.25 2.25 0 002.25 2.25z',
  },
  {
    id: 'layout-profiles',
    title: 'Layout Profiles',
    description: 'Manage saved panel layouts across all pages',
    category: 'Configuration',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
]

// ---------------------------------------------------------------------------
// Re-categorize imported panels for the universal workspace catalog
// ---------------------------------------------------------------------------

function recategorize(panels: PanelDefinition[], category: string): PanelDefinition[] {
  return panels.map(p => ({ ...p, category }))
}

export const WORKSPACE_PANELS: PanelDefinition[] = [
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
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const WORKSPACE_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'default',
    name: 'Default',
    description: 'Saved views and bookmarks side by side',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
  {
    key: 'reference',
    name: 'Reference',
    description: 'Shortcuts and profiles for setup',
    icon: 'M6.75 7.5l3 2.25-3 2.25m4.5 0h3m-9 8.25h13.5A2.25 2.25 0 0021 18V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v12a2.25 2.25 0 002.25 2.25z',
  },
  {
    key: 'analysis',
    name: 'Analysis',
    description: 'KPI cards, throughput, top suspicious accounts, and activity feed',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    key: 'monitoring',
    name: 'Monitoring',
    description: 'Threat map, pipeline kanban, alert feed, and recent alerts',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'investigation',
    name: 'Investigation',
    description: 'Entity graph, network graph, campaign list, and activity feed',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildWorkspacePreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'reference':
      return buildReference(api)
    case 'analysis':
      return buildAnalysis(api)
    case 'monitoring':
      return buildMonitoring(api)
    case 'investigation':
      return buildInvestigation(api)
    default:
      return buildDefault(api)
  }
}

function buildDefault(api: DockviewApi) {
  const views = api.addPanel({
    id: 'saved-views', component: 'saved-views', title: 'Saved Views',
  })
  api.addPanel({
    id: 'bookmarked-campaigns', component: 'bookmarked-campaigns', title: 'Bookmarked Campaigns',
    position: { referencePanel: views, direction: 'right' },
  })
  api.addPanel({
    id: 'keyboard-shortcuts', component: 'keyboard-shortcuts', title: 'Keyboard Shortcuts',
    position: { referencePanel: views, direction: 'below' },
  })
  api.addPanel({
    id: 'layout-profiles', component: 'layout-profiles', title: 'Layout Profiles',
    position: { referencePanel: views, direction: 'within' },
    inactive: true,
  })
}

function buildReference(api: DockviewApi) {
  const shortcuts = api.addPanel({
    id: 'keyboard-shortcuts', component: 'keyboard-shortcuts', title: 'Keyboard Shortcuts',
  })
  api.addPanel({
    id: 'layout-profiles', component: 'layout-profiles', title: 'Layout Profiles',
    position: { referencePanel: shortcuts, direction: 'right' },
  })
  api.addPanel({
    id: 'saved-views', component: 'saved-views', title: 'Saved Views',
    position: { referencePanel: shortcuts, direction: 'below' },
  })
}

// -- Analysis: KPI cards + throughput + top suspicious + activity feed
function buildAnalysis(api: DockviewApi) {
  const kpi = api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
  })
  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: kpi, direction: 'right' },
  })
  const topSuspicious = api.addPanel({
    id: 'top-suspicious', component: 'top-suspicious', title: 'Top Suspicious Accounts',
    position: { referencePanel: kpi, direction: 'below' },
  })
  api.addPanel({
    id: 'activity-feed', component: 'activity-feed', title: 'Intelligence Feed',
    position: { referencePanel: topSuspicious, direction: 'right' },
  })
}

// -- Monitoring: threat map + pipeline kanban + alert feed + recent alerts
function buildMonitoring(api: DockviewApi) {
  const threatMap = api.addPanel({
    id: 'threat-map', component: 'threat-map', title: 'Threat Map',
  })
  const kanban = api.addPanel({
    id: 'pipeline-kanban', component: 'pipeline-kanban', title: 'Analysis Pipeline',
    position: { referencePanel: threatMap, direction: 'right' },
  })
  const alertFeed = api.addPanel({
    id: 'alert-feed', component: 'alert-feed', title: 'Alert Feed',
    position: { referencePanel: threatMap, direction: 'below' },
  })
  api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
    position: { referencePanel: alertFeed, direction: 'right' },
  })
}

// -- Investigation: entity graph + network graph + campaign list + activity feed
function buildInvestigation(api: DockviewApi) {
  const entityGraph = api.addPanel({
    id: 'entity-graph', component: 'entity-graph', title: 'Entity Graph',
  })
  const networkGraph = api.addPanel({
    id: 'network-graph', component: 'network-graph', title: 'Network Graph',
    position: { referencePanel: entityGraph, direction: 'right' },
  })
  const campaignList = api.addPanel({
    id: 'campaign-list', component: 'campaign-list', title: 'Campaign List',
    position: { referencePanel: entityGraph, direction: 'below' },
  })
  api.addPanel({
    id: 'activity-feed', component: 'activity-feed', title: 'Intelligence Feed',
    position: { referencePanel: campaignList, direction: 'right' },
  })
}
