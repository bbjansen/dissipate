import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const ALERTS_PANELS: PanelDefinition[] = [
  {
    id: 'alert-feed',
    title: 'Alert Feed',
    description: 'Scrollable list of alerts with acknowledge and dismiss actions',
    category: 'Alerts',
    icon: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
  },
  {
    id: 'alert-stats',
    title: 'Alert Stats',
    description: 'Summary metrics by severity with 24h trend comparison',
    category: 'Overview',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    id: 'alert-timeline',
    title: 'Severity Timeline',
    description: 'Stacked area chart of alert severity over the past 24 hours',
    category: 'Overview',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'alert-filters',
    title: 'Filters',
    description: 'Severity, type, date range, and search controls',
    category: 'Controls',
    icon: 'M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z',
  },
  {
    id: 'alert-response',
    title: 'Response Tracker',
    description: 'Average response times from creation to acknowledgment over 7 days',
    category: 'Overview',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'alert-geographic',
    title: 'Geographic Breakdown',
    description: 'Alert distribution by geographic region',
    category: 'Overview',
    icon: 'M20.893 13.393l-1.135-1.135a2.252 2.252 0 01-.421-.585l-1.08-2.16a.414.414 0 00-.663-.107.827.827 0 01-.812.21l-1.273-.363a.89.89 0 00-.738 1.595l.587.39c.59.395.674 1.23.172 1.732l-.2.2c-.212.212-.33.498-.33.796v.41c0 .409-.11.809-.32 1.158l-1.315 2.191a2.11 2.11 0 01-1.81 1.025 1.055 1.055 0 01-1.055-1.055v-1.172c0-.92-.56-1.747-1.414-2.089l-.655-.261a2.25 2.25 0 01-1.383-2.46l.007-.042a2.25 2.25 0 01.29-.787l.09-.15a2.25 2.25 0 012.37-1.048l1.178.236a1.125 1.125 0 001.302-.795l.208-.73a1.125 1.125 0 00-.578-1.315l-.665-.332-.091.091a2.25 2.25 0 01-1.591.659h-.18c-.249 0-.487.1-.662.274a.931.931 0 01-1.458-1.137l1.411-2.353a2.25 2.25 0 00.286-.76m11.928 9.869A9 9 0 008.965 3.525m11.928 9.868A9 9 0 118.965 3.525',
  },
]

// ---------------------------------------------------------------------------
// Layout presets — 3 configurations
// ---------------------------------------------------------------------------

export const ALERTS_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'monitor',
    name: 'Monitor',
    description: 'Feed on the left with timeline and stats on the right',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'triage',
    name: 'Triage',
    description: 'Feed dominant full width with stats and filters below',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'overview',
    name: 'Overview',
    description: 'Stats and timeline across the top, feed below',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildAlertsPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'monitor':
      return buildMonitor(api)
    case 'triage':
      return buildTriage(api)
    case 'overview':
      return buildOverview(api)
    default:
      return buildMonitor(api)
  }
}

// -- Monitor: Feed 60% left + timeline right, stats tabbed with timeline, response + geo below
function buildMonitor(api: DockviewApi) {
  const feed = api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
  })

  const timeline = api.addPanel({
    id: 'alert-timeline',
    component: 'alert-timeline',
    title: 'Severity Timeline',
    position: { referencePanel: feed, direction: 'right' },
  })

  api.addPanel({
    id: 'alert-stats',
    component: 'alert-stats',
    title: 'Alert Stats',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })

  const response = api.addPanel({
    id: 'alert-response',
    component: 'alert-response',
    title: 'Response Tracker',
    position: { referencePanel: timeline, direction: 'below' },
  })

  api.addPanel({
    id: 'alert-geographic',
    component: 'alert-geographic',
    title: 'Geographic Breakdown',
    position: { referencePanel: response, direction: 'right' },
  })
}

// -- Triage: Feed dominant full width, stats + filters below
function buildTriage(api: DockviewApi) {
  const feed = api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
  })

  const stats = api.addPanel({
    id: 'alert-stats',
    component: 'alert-stats',
    title: 'Alert Stats',
    position: { referencePanel: feed, direction: 'below' },
  })

  api.addPanel({
    id: 'alert-filters',
    component: 'alert-filters',
    title: 'Filters',
    position: { referencePanel: stats, direction: 'right' },
  })
}

// -- Overview: Stats + timeline top, response + geo middle, feed bottom
function buildOverview(api: DockviewApi) {
  const stats = api.addPanel({
    id: 'alert-stats',
    component: 'alert-stats',
    title: 'Alert Stats',
  })

  api.addPanel({
    id: 'alert-timeline',
    component: 'alert-timeline',
    title: 'Severity Timeline',
    position: { referencePanel: stats, direction: 'right' },
  })

  const response = api.addPanel({
    id: 'alert-response',
    component: 'alert-response',
    title: 'Response Tracker',
    position: { referencePanel: stats, direction: 'below' },
  })

  api.addPanel({
    id: 'alert-geographic',
    component: 'alert-geographic',
    title: 'Geographic Breakdown',
    position: { referencePanel: response, direction: 'right' },
  })

  api.addPanel({
    id: 'alert-feed',
    component: 'alert-feed',
    title: 'Alert Feed',
    position: { referencePanel: response, direction: 'below' },
  })
}
