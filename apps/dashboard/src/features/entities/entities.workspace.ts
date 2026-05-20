import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const ENTITIES_PANELS: PanelDefinition[] = [
  {
    id: 'entity-graph',
    title: 'Entity Graph',
    description: 'Force-directed graph of entity co-occurrence relationships',
    category: 'Visualization',
    icon: 'M12 2L22 8.5V15.5L12 22L2 15.5V8.5L12 2z',
  },
  {
    id: 'entity-table',
    title: 'Entity Table',
    description: 'Sortable, paginated table of all detected entities',
    category: 'Entities',
    icon: 'M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M12 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 0v1.5c0 .621-.504 1.125-1.125 1.125',
  },
]

// ---------------------------------------------------------------------------
// Layout presets — 3 configurations
// ---------------------------------------------------------------------------

export const ENTITIES_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'explorer',
    name: 'Explorer',
    description: 'Graph left (60%) with entity table right (40%)',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
  {
    key: 'table-focus',
    name: 'Table Focus',
    description: 'Entity table full width with graph tabbed behind',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
  {
    key: 'graph-focus',
    name: 'Graph Focus',
    description: 'Graph dominant with table in a compact side panel',
    icon: 'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5a2.25 2.25 0 002.25-2.25V5.25a2.25 2.25 0 00-2.25-2.25H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['entity-graph', 'entity-table']

export function buildEntitiesPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'explorer':
      return buildExplorer(api)
    case 'table-focus':
      return buildTableFocus(api)
    case 'graph-focus':
      return buildGraphFocus(api)
    default:
      return buildExplorer(api)
  }
}

// -- Explorer: Graph (60%) + Table (40%) side by side
function buildExplorer(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Entity Graph',
  })
  api.addPanel({
    id: 'entity-table',
    component: 'entity-table',
    title: 'Entity Table',
    position: { referencePanel: graph, direction: 'right' },
  })
}

// -- Table Focus: Table full width, graph tabbed behind
function buildTableFocus(api: DockviewApi) {
  const table = api.addPanel({
    id: 'entity-table',
    component: 'entity-table',
    title: 'Entity Table',
  })
  api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Entity Graph',
    position: { referencePanel: table, direction: 'within' },
    inactive: true,
  })
}

// -- Graph Focus: Graph dominant, table compact on the right
function buildGraphFocus(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Entity Graph',
  })
  api.addPanel({
    id: 'entity-table',
    component: 'entity-table',
    title: 'Entity Table',
    position: { referencePanel: graph, direction: 'right' },
  })
}
