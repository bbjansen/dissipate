import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const AUDIT_PANELS: PanelDefinition[] = [
  {
    id: 'audit-log',
    title: 'Audit Log',
    description: 'Paginated table of all audit entries with expandable JSON details',
    category: 'Audit',
    icon: 'M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M12 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 0v1.5c0 .621-.504 1.125-1.125 1.125',
  },
  {
    id: 'audit-timeline',
    title: 'Activity Timeline',
    description: 'Area chart showing audit event frequency over time',
    category: 'Analytics',
    icon: 'M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5m.75-9l3-3 2.148 2.148A12.061 12.061 0 0116.5 7.605',
  },
  {
    id: 'audit-actions',
    title: 'Action Breakdown',
    description: 'Horizontal bar chart showing count of each action type',
    category: 'Analytics',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    id: 'audit-actors',
    title: 'Actor Activity',
    description: 'Bar chart showing top 10 most active actors',
    category: 'Analytics',
    icon: 'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-1.06M18.75 6.75a3 3 0 11-6 0 3 3 0 016 0zm-2.25 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12 12.75a3 3 0 11-6 0 3 3 0 016 0z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const AUDIT_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'overview',
    name: 'Overview',
    description: 'Log table hero left, timeline + charts right',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
  {
    key: 'table',
    name: 'Table',
    description: 'Log table full width, charts tabbed below',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
  {
    key: 'analytics',
    name: 'Analytics',
    description: 'Timeline top, action + actor charts below, log tabbed with timeline',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildAuditPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'overview':
      return buildOverview(api)
    case 'table':
      return buildTable(api)
    case 'analytics':
      return buildAnalytics(api)
    default:
      return buildOverview(api)
  }
}

// -- Overview: log table hero left 60%, timeline right top, actions + actors tabbed right bottom
function buildOverview(api: DockviewApi) {
  const logPanel = api.addPanel({
    id: 'audit-log',
    component: 'audit-log',
    title: 'Audit Log',
  })

  const timeline = api.addPanel({
    id: 'audit-timeline',
    component: 'audit-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: logPanel, direction: 'right' },
  })

  const actions = api.addPanel({
    id: 'audit-actions',
    component: 'audit-actions',
    title: 'Action Breakdown',
    position: { referencePanel: timeline, direction: 'below' },
  })

  api.addPanel({
    id: 'audit-actors',
    component: 'audit-actors',
    title: 'Actor Activity',
    position: { referencePanel: actions, direction: 'within' },
    inactive: true,
  })
}

// -- Table: log table full width top, charts tabbed below
function buildTable(api: DockviewApi) {
  const logPanel = api.addPanel({
    id: 'audit-log',
    component: 'audit-log',
    title: 'Audit Log',
  })

  const timeline = api.addPanel({
    id: 'audit-timeline',
    component: 'audit-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: logPanel, direction: 'below' },
  })

  api.addPanel({
    id: 'audit-actions',
    component: 'audit-actions',
    title: 'Action Breakdown',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'audit-actors',
    component: 'audit-actors',
    title: 'Actor Activity',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })
}

// -- Analytics: timeline top, actions left + actors right below, log tabbed with timeline
function buildAnalytics(api: DockviewApi) {
  const timeline = api.addPanel({
    id: 'audit-timeline',
    component: 'audit-timeline',
    title: 'Activity Timeline',
  })

  api.addPanel({
    id: 'audit-log',
    component: 'audit-log',
    title: 'Audit Log',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })

  const actions = api.addPanel({
    id: 'audit-actions',
    component: 'audit-actions',
    title: 'Action Breakdown',
    position: { referencePanel: timeline, direction: 'below' },
  })

  api.addPanel({
    id: 'audit-actors',
    component: 'audit-actors',
    title: 'Actor Activity',
    position: { referencePanel: actions, direction: 'right' },
  })
}
