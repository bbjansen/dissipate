import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const ACCOUNTS_PANELS: PanelDefinition[] = [
  {
    id: 'account-table',
    title: 'Account Table',
    description: 'Sortable, paginated table of all detected accounts',
    category: 'Accounts',
    icon: 'M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M12 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 0v1.5c0 .621-.504 1.125-1.125 1.125',
  },
  {
    id: 'account-scatter-plot',
    title: 'Risk Scatter Plot',
    description: 'Automation vs coordination scatter with platform coloring',
    category: 'Visualization',
    icon: 'M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5m.75-9l3-3 2.148 2.148A12.061 12.061 0 0116.5 7.605',
  },
  {
    id: 'score-heatmap',
    title: 'Score Heatmap',
    description: 'Score distribution heatmap with risk quadrants',
    category: 'Visualization',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
  {
    id: 'account-filters',
    title: 'Filters',
    description: 'Search, score thresholds, platform, and sort controls',
    category: 'Controls',
    icon: 'M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets — 3 configurations
// ---------------------------------------------------------------------------

export const ACCOUNTS_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'explorer',
    name: 'Explorer',
    description: 'Default layout with account table and score heatmap side by side',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
  {
    key: 'analysis',
    name: 'Analysis',
    description: 'Scatter plot prominent with heatmap and table for deep analysis',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Clean view with just the account table',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['account-table', 'account-filters']

export function buildAccountsPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'explorer':
      return buildExplorer(api)
    case 'analysis':
      return buildAnalysis(api)
    case 'minimal':
      return buildMinimal(api)
    default:
      return buildExplorer(api)
  }
}

// -- Explorer: Table (60%) + Heatmap (40%) side by side
function buildExplorer(api: DockviewApi) {
  const table = api.addPanel({
    id: 'account-table',
    component: 'account-table',
    title: 'Account Table',
  })
  api.addPanel({
    id: 'score-heatmap',
    component: 'score-heatmap',
    title: 'Score Heatmap',
    position: { referencePanel: table, direction: 'right' },
  })
}

// -- Analysis: Scatter plot hero top, heatmap + table bottom
function buildAnalysis(api: DockviewApi) {
  const scatter = api.addPanel({
    id: 'account-scatter-plot',
    component: 'account-scatter-plot',
    title: 'Risk Scatter Plot',
  })
  const heatmap = api.addPanel({
    id: 'score-heatmap',
    component: 'score-heatmap',
    title: 'Score Heatmap',
    position: { referencePanel: scatter, direction: 'below' },
  })
  api.addPanel({
    id: 'account-table',
    component: 'account-table',
    title: 'Account Table',
    position: { referencePanel: heatmap, direction: 'right' },
  })
}

// -- Minimal: Just the table
function buildMinimal(api: DockviewApi) {
  api.addPanel({
    id: 'account-table',
    component: 'account-table',
    title: 'Account Table',
  })
}
