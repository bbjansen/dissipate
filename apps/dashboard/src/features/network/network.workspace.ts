import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const NETWORK_PANELS: PanelDefinition[] = [
  {
    id: 'network-graph',
    title: 'Network Graph',
    description: 'Interactive force-directed graph of CIB relationships',
    category: 'Graph',
    icon: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z',
  },
  {
    id: 'network-stats',
    title: 'Network Stats',
    description: 'Node count, edge count, clusters, and average weight',
    category: 'Analysis',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    id: 'network-neighborhood',
    title: 'Neighborhood',
    description: 'Node detail sidebar with ego graph and neighbor list',
    category: 'Analysis',
    icon: 'M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83',
  },
  {
    id: 'network-top-edges',
    title: 'Top Edges',
    description: 'Highest-weight edges ranked with sparklines',
    category: 'Analysis',
    icon: 'M6 3v18M18 3v18M3 12h18M3 6h18M3 18h18',
  },
  {
    id: 'network-path-finder',
    title: 'Path Finder',
    description: 'Find shortest path between two accounts',
    category: 'Investigation',
    icon: 'M3 12h4l3-9 4 18 3-9h4',
  },
  {
    id: 'network-time-slider',
    title: 'Time Slider',
    description: 'Historical replay of network evolution',
    category: 'Replay',
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'network-legend',
    title: 'Legend',
    description: 'Edge type colors, node colors, and sizing guide',
    category: 'Graph',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
  },
  {
    id: 'network-selection',
    title: 'Selection',
    description: 'Multi-select aggregate stats and actions',
    category: 'Investigation',
    icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const NETWORK_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'analysis',
    name: 'Analysis',
    description: 'Graph hero 70%, stats + neighborhood right, path finder + top edges tabbed bottom-left, timeline bottom',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'monitoring',
    name: 'Monitoring',
    description: 'Graph dominant with minimal overlays for real-time observation',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'investigation',
    name: 'Investigation',
    description: 'Graph left 50%, neighborhood + path finder right 50% for deep-dive',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['network-graph', 'network-stats', 'network-legend', 'network-neighborhood']

export function buildNetworkPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'analysis':
      return buildAnalysis(api)
    case 'monitoring':
      return buildMonitoring(api)
    case 'investigation':
      return buildInvestigation(api)
    default:
      return buildAnalysis(api)
  }
}

// ── Analysis: Graph hero 70%, stats + neighborhood right, details bottom ──
function buildAnalysis(api: DockviewApi) {
  // Graph hero — main canvas (left, dominant)
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  })

  // Right sidebar: stats on top
  const stats = api.addPanel({
    id: 'network-stats',
    component: 'network-stats',
    title: 'Network Stats',
    position: { referencePanel: graph, direction: 'right' },
  })

  // Right sidebar: neighborhood below stats
  api.addPanel({
    id: 'network-neighborhood',
    component: 'network-neighborhood',
    title: 'Neighborhood',
    position: { referencePanel: stats, direction: 'below' },
  })

  // Bottom-left: path finder
  const pathFinder = api.addPanel({
    id: 'network-path-finder',
    component: 'network-path-finder',
    title: 'Path Finder',
    position: { referencePanel: graph, direction: 'below' },
  })

  // Bottom-left: top edges tabbed with path finder
  api.addPanel({
    id: 'network-top-edges',
    component: 'network-top-edges',
    title: 'Top Edges',
    position: { referencePanel: pathFinder, direction: 'within' },
    inactive: true,
  })

  // Bottom row: time slider to the right of the tabbed panels
  api.addPanel({
    id: 'network-time-slider',
    component: 'network-time-slider',
    title: 'Time Slider',
    position: { referencePanel: pathFinder, direction: 'right' },
  })
}

// ── Monitoring: Graph dominant with stats and legend ──
function buildMonitoring(api: DockviewApi) {
  // Graph fills the workspace
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  })

  // Stats in a small right sidebar
  const stats = api.addPanel({
    id: 'network-stats',
    component: 'network-stats',
    title: 'Network Stats',
    position: { referencePanel: graph, direction: 'right' },
  })

  // Legend tabbed with stats
  api.addPanel({
    id: 'network-legend',
    component: 'network-legend',
    title: 'Legend',
    position: { referencePanel: stats, direction: 'within' },
    inactive: true,
  })

  // Time slider below graph
  api.addPanel({
    id: 'network-time-slider',
    component: 'network-time-slider',
    title: 'Time Slider',
    position: { referencePanel: graph, direction: 'below' },
  })
}

// ── Investigation: Graph left 50%, details right 50% ──
function buildInvestigation(api: DockviewApi) {
  // Graph — left half
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  })

  // Right half: neighborhood on top
  const neighborhood = api.addPanel({
    id: 'network-neighborhood',
    component: 'network-neighborhood',
    title: 'Neighborhood',
    position: { referencePanel: graph, direction: 'right' },
  })

  // Right half: path finder below neighborhood
  const pathFinder = api.addPanel({
    id: 'network-path-finder',
    component: 'network-path-finder',
    title: 'Path Finder',
    position: { referencePanel: neighborhood, direction: 'below' },
  })

  // Selection tabbed with path finder
  api.addPanel({
    id: 'network-selection',
    component: 'network-selection',
    title: 'Selection',
    position: { referencePanel: pathFinder, direction: 'within' },
    inactive: true,
  })

  // Top edges below path finder
  api.addPanel({
    id: 'network-top-edges',
    component: 'network-top-edges',
    title: 'Top Edges',
    position: { referencePanel: pathFinder, direction: 'below' },
  })

  // Time slider at the bottom spanning full width
  api.addPanel({
    id: 'network-time-slider',
    component: 'network-time-slider',
    title: 'Time Slider',
    position: { referencePanel: graph, direction: 'below' },
  })
}
