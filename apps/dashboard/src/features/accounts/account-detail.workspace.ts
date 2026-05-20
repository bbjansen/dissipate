import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions
// ---------------------------------------------------------------------------

export const ACCOUNT_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'threat-profile',
    title: 'Threat Profile',
    description: 'Classification, risk level, and behavioral indicators',
    category: 'Identity',
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  },
  {
    id: 'score-card',
    title: 'Score Card',
    description: 'Automation and coordination gauges with account metadata',
    category: 'Identity',
    icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  },
  {
    id: 'activity-calendar',
    title: 'Activity Calendar',
    description: '90-day activity heatmap with observation density',
    category: 'Behavior',
    icon: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5',
  },
  {
    id: 'score-history',
    title: 'Score History',
    description: 'Time-series chart of automation and coordination scores',
    category: 'Behavior',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'posting-pattern',
    title: 'Posting Pattern',
    description: 'Hourly posting distribution with off-hours detection',
    category: 'Behavior',
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'campaign-list',
    title: 'Campaigns',
    description: 'Campaign memberships with status and coordination scores',
    category: 'Intelligence',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
  },
  {
    id: 'observation-timeline',
    title: 'Observations',
    description: 'Chronological observation feed with expandable details',
    category: 'Intelligence',
    icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z',
  },
  {
    id: 'edge-list',
    title: 'Connected Accounts',
    description: 'Edge list with peer accounts, types, and weights',
    category: 'Network',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
  {
    id: 'entity-panel',
    title: 'Entities',
    description: 'Extracted entity mentions with frequency bars',
    category: 'Intelligence',
    icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
  },
  {
    id: 'network-mini',
    title: 'Network Neighborhood',
    description: 'Local graph visualization of connected accounts',
    category: 'Network',
    icon: 'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9',
  },
  {
    id: 'demographic-profile',
    title: 'Demographic Profile',
    description: 'Aggregated demographic signals from account observations',
    category: 'Analysis',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    id: 'behavior-fingerprint',
    title: 'Behavior Fingerprint',
    description: 'Radar chart of behavioral scores and activity metrics',
    category: 'Analysis',
    icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  },
  {
    id: 'narrative-breakdown',
    title: 'Narrative Breakdown',
    description: 'Distribution of narrative categories across observations',
    category: 'Analysis',
    icon: 'M3 4h18M3 8h18M3 12h12M3 16h8',
  },
  {
    id: 'tactic-usage',
    title: 'Tactic Usage',
    description: 'Top manipulation tactics used in account observations',
    category: 'Analysis',
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  },
  {
    id: 'language-profile',
    title: 'Language Profile',
    description: 'Top languages used across account observations',
    category: 'Deep Analysis',
    icon: 'M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C13.18 5.567 14.057 6 15 6.75m0 0l3 3m-3-3l-3 3',
  },
  {
    id: 'hashtag-cloud',
    title: 'Hashtag Cloud',
    description: 'Frequency-weighted cloud of hashtags from observations',
    category: 'Deep Analysis',
    icon: 'M5.25 8.25h15m-16.5 7.5h15m-1.8-13.5l-3.9 19.5m-2.1-19.5l-3.9 19.5',
  },
  {
    id: 'engagement-chart',
    title: 'Engagement Chart',
    description: 'Multi-line engagement metrics over time (likes, reposts, replies, quotes, views)',
    category: 'Deep Analysis',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    id: 'coordination-network',
    title: 'Coordination Network',
    description: 'Top coordinated neighbor accounts by edge weight',
    category: 'Deep Analysis',
    icon: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5',
  },
  {
    id: 'risk-timeline',
    title: 'Risk Timeline',
    description: 'Combined score history and observation events on a single timeline',
    category: 'Deep Analysis',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const ACCOUNT_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'full-profile',
    name: 'Full Profile',
    description: 'All panels grouped by identity, behavior, and intelligence',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
  {
    key: 'investigation',
    name: 'Investigation',
    description: 'Edges, campaigns, and network prominent for deep investigation',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
  {
    key: 'overview',
    name: 'Overview',
    description: 'Threat profile, scores, and observations for quick assessment',
    icon: 'M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['score-card', 'activity-calendar', 'network-mini']

export function buildAccountDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'full-profile':
      return buildFullProfile(api)
    case 'investigation':
      return buildInvestigation(api)
    case 'overview':
      return buildOverview(api)
    default:
      return buildFullProfile(api)
  }
}

// Full Profile: Two columns -- identity/behavior left, intelligence/network right
function buildFullProfile(api: DockviewApi) {
  // Left column top: Threat Profile
  const threatProfile = api.addPanel({
    id: 'threat-profile',
    component: 'threat-profile',
    title: 'Threat Profile',
  })

  // Left column: Score Card (tabbed with threat profile)
  api.addPanel({
    id: 'score-card',
    component: 'score-card',
    title: 'Score Card',
    position: { referencePanel: threatProfile, direction: 'within' },
    inactive: true,
  })

  // Left column middle: Activity Calendar
  const activityCalendar = api.addPanel({
    id: 'activity-calendar',
    component: 'activity-calendar',
    title: 'Activity Calendar',
    position: { referencePanel: threatProfile, direction: 'below' },
  })

  // Left column middle: Score History (tabbed with activity)
  api.addPanel({
    id: 'score-history',
    component: 'score-history',
    title: 'Score History',
    position: { referencePanel: activityCalendar, direction: 'within' },
    inactive: true,
  })

  // Left column bottom: Posting Pattern
  const postingPattern = api.addPanel({
    id: 'posting-pattern',
    component: 'posting-pattern',
    title: 'Posting Pattern',
    position: { referencePanel: activityCalendar, direction: 'below' },
  })

  // Right column top: Campaigns
  const campaignList = api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaigns',
    position: { referencePanel: threatProfile, direction: 'right' },
  })

  // Right column top: Observations (tabbed with campaigns)
  api.addPanel({
    id: 'observation-timeline',
    component: 'observation-timeline',
    title: 'Observations',
    position: { referencePanel: campaignList, direction: 'within' },
    inactive: true,
  })

  // Right column middle: Edges
  const edgeList = api.addPanel({
    id: 'edge-list',
    component: 'edge-list',
    title: 'Connected Accounts',
    position: { referencePanel: campaignList, direction: 'below' },
  })

  // Right column middle: Entities (tabbed with edges)
  api.addPanel({
    id: 'entity-panel',
    component: 'entity-panel',
    title: 'Entities',
    position: { referencePanel: edgeList, direction: 'within' },
    inactive: true,
  })

  // Right column bottom: Network Mini
  const networkMini = api.addPanel({
    id: 'network-mini',
    component: 'network-mini',
    title: 'Network Neighborhood',
    position: { referencePanel: edgeList, direction: 'below' },
  })

  // Analysis row: Demographic Profile + Behavior Fingerprint below left column
  const demographicProfile = api.addPanel({
    id: 'demographic-profile',
    component: 'demographic-profile',
    title: 'Demographic Profile',
    position: { referencePanel: postingPattern, direction: 'below' },
  })

  // Analysis row: Behavior Fingerprint (tabbed with demographic)
  api.addPanel({
    id: 'behavior-fingerprint',
    component: 'behavior-fingerprint',
    title: 'Behavior Fingerprint',
    position: { referencePanel: demographicProfile, direction: 'within' },
    inactive: true,
  })

  // Analysis row: Narrative Breakdown + Tactic Usage below right column
  const narrativeBreakdown = api.addPanel({
    id: 'narrative-breakdown',
    component: 'narrative-breakdown',
    title: 'Narrative Breakdown',
    position: { referencePanel: networkMini, direction: 'below' },
  })

  // Analysis row: Tactic Usage (tabbed with narrative)
  api.addPanel({
    id: 'tactic-usage',
    component: 'tactic-usage',
    title: 'Tactic Usage',
    position: { referencePanel: narrativeBreakdown, direction: 'within' },
    inactive: true,
  })
}

// Investigation: Edges + Campaigns dominant, network prominent
function buildInvestigation(api: DockviewApi) {
  // Top-left: Edge List (dominant)
  const edgeList = api.addPanel({
    id: 'edge-list',
    component: 'edge-list',
    title: 'Connected Accounts',
  })

  // Top-right: Campaign List
  const campaignList = api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaigns',
    position: { referencePanel: edgeList, direction: 'right' },
  })

  // Top-right: Observations (tabbed with campaigns)
  api.addPanel({
    id: 'observation-timeline',
    component: 'observation-timeline',
    title: 'Observations',
    position: { referencePanel: campaignList, direction: 'within' },
    inactive: true,
  })

  // Bottom-left: Network Mini
  const networkMini = api.addPanel({
    id: 'network-mini',
    component: 'network-mini',
    title: 'Network Neighborhood',
    position: { referencePanel: edgeList, direction: 'below' },
  })

  // Bottom-left: Entity Panel (tabbed with network)
  api.addPanel({
    id: 'entity-panel',
    component: 'entity-panel',
    title: 'Entities',
    position: { referencePanel: networkMini, direction: 'within' },
    inactive: true,
  })

  // Bottom-right: Threat Profile
  const threatProfile = api.addPanel({
    id: 'threat-profile',
    component: 'threat-profile',
    title: 'Threat Profile',
    position: { referencePanel: networkMini, direction: 'right' },
  })

  // Bottom-right: Score Card (tabbed)
  api.addPanel({
    id: 'score-card',
    component: 'score-card',
    title: 'Score Card',
    position: { referencePanel: threatProfile, direction: 'within' },
    inactive: true,
  })
}

// Overview: Threat profile, scores, and observations for quick assessment
function buildOverview(api: DockviewApi) {
  // Left: Threat Profile
  const threatProfile = api.addPanel({
    id: 'threat-profile',
    component: 'threat-profile',
    title: 'Threat Profile',
  })

  // Left: Score Card (below threat profile)
  api.addPanel({
    id: 'score-card',
    component: 'score-card',
    title: 'Score Card',
    position: { referencePanel: threatProfile, direction: 'below' },
  })

  // Right: Observation Timeline
  const observations = api.addPanel({
    id: 'observation-timeline',
    component: 'observation-timeline',
    title: 'Observations',
    position: { referencePanel: threatProfile, direction: 'right' },
  })

  // Right bottom: Score History
  api.addPanel({
    id: 'score-history',
    component: 'score-history',
    title: 'Score History',
    position: { referencePanel: observations, direction: 'below' },
  })
}
