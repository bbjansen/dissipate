import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const INVESTIGATIONS_LIST_PANELS: PanelDefinition[] = [
  {
    id: 'investigation-list',
    title: 'Investigation List',
    description: 'Card list of all investigations with status, severity, and details',
    category: 'Investigations',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
  {
    id: 'investigation-filters',
    title: 'Filters',
    description: 'Search, status, severity, and sort controls',
    category: 'Controls',
    icon: 'M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z',
  },
  {
    id: 'investigation-stats',
    title: 'Summary Stats',
    description: 'Overview statistics for all investigations',
    category: 'Analytics',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const INVESTIGATIONS_LIST_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'case-manager',
    name: 'Case Manager',
    description: 'Filters on the left, investigation list on the right',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
  {
    key: 'triage',
    name: 'Triage',
    description: 'Stats overview on top, investigation list below',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Clean view with just the investigation list',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildInvestigationsListPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'case-manager':
      return buildCaseManager(api)
    case 'triage':
      return buildTriage(api)
    case 'minimal':
      return buildMinimal(api)
    default:
      return buildCaseManager(api)
  }
}

// -- Case Manager: Filters (left) + List (right)
function buildCaseManager(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'investigation-filters',
    component: 'investigation-filters',
    title: 'Filters',
  })
  api.addPanel({
    id: 'investigation-list',
    component: 'investigation-list',
    title: 'Investigation List',
    position: { referencePanel: filters, direction: 'right' },
  })
}

// -- Triage: Stats (top full width) + List (below full width)
function buildTriage(api: DockviewApi) {
  const stats = api.addPanel({
    id: 'investigation-stats',
    component: 'investigation-stats',
    title: 'Summary Stats',
  })
  api.addPanel({
    id: 'investigation-list',
    component: 'investigation-list',
    title: 'Investigation List',
    position: { referencePanel: stats, direction: 'below' },
  })
}

// -- Minimal: Just the list
function buildMinimal(api: DockviewApi) {
  api.addPanel({
    id: 'investigation-list',
    component: 'investigation-list',
    title: 'Investigation List',
  })
}
