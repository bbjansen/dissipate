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

export const NETWORK_PANELS: PanelDefinition[] = [
  {
    id: 'network-graph',
    title: 'Network Graph',
    description: 'Interactive force-directed graph of CIB relationships',
    category: 'Visualization',
    icon: 'share-2',
    size: 'large',
  },
  {
    id: 'network-stats',
    title: 'Network Stats',
    description: 'Node count, edge count, clusters, and average weight',
    category: 'Overview',
    icon: 'bar-chart-3',
    size: 'small',
  },
  {
    id: 'network-neighborhood',
    title: 'Neighborhood',
    description: 'Node detail sidebar with ego graph and neighbor list',
    category: 'Drill-down',
    icon: 'users',
    size: 'medium',
  },
  {
    id: 'network-top-edges',
    title: 'Top Edges',
    description: 'Highest-weight edges ranked with sparklines',
    category: 'Drill-down',
    icon: 'list-ordered',
    size: 'medium',
  },
  {
    id: 'network-path-finder',
    title: 'Path Finder',
    description: 'Find shortest path between two accounts',
    category: 'Drill-down',
    icon: 'route',
    size: 'medium',
  },
  {
    id: 'network-time-slider',
    title: 'Time Slider',
    description: 'Historical replay of network evolution',
    category: 'Trends',
    icon: 'clock',
    size: 'medium',
  },
  {
    id: 'network-legend',
    title: 'Legend',
    description: 'Edge type colors, node colors, and sizing guide',
    category: 'Overview',
    icon: 'info',
    size: 'small',
  },
  {
    id: 'network-selection',
    title: 'Selection',
    description: 'Multi-select aggregate stats and actions',
    category: 'Drill-down',
    icon: 'check-square',
    size: 'small',
  },
];

export const NETWORK_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'topology',
    name: "What's the network topology?",
    description: 'Force-directed graph with stats and legend.',
    icon: 'share-2',
    group: 'narrative',
  },
  {
    key: 'most-connected',
    name: 'Who are the most connected actors?',
    description: 'Graph hero with top edges and neighborhood drill-down.',
    icon: 'users',
    group: 'narrative',
  },
  {
    key: 'connection-paths',
    name: 'How are these accounts connected?',
    description: 'Graph with path finder and neighborhood detail.',
    icon: 'route',
    group: 'narrative',
  },
  {
    key: 'network-evolved',
    name: 'How did the network evolve?',
    description: 'Graph with time slider scrubber and stats.',
    icon: 'clock',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every network panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const NETWORK_DEFAULT_PRESET = 'topology';

export const guestPanels: string[] = [];

export function buildNetworkPreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'topology':
      return buildTopology(api);
    case 'most-connected':
      return buildMostConnected(api);
    case 'connection-paths':
      return buildConnectionPaths(api);
    case 'network-evolved':
      return buildEvolved(api);
    case 'all-widgets':
      return buildAllWidgets(api, NETWORK_PANELS);
    default:
      return buildTopology(api);
  }
}

function buildTopology(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  });
  const stats = api.addPanel({
    id: 'network-stats',
    component: 'network-stats',
    title: 'Network Stats',
    position: { referencePanel: graph, direction: 'right' },
  });
  api.addPanel({
    id: 'network-legend',
    component: 'network-legend',
    title: 'Legend',
    position: { referencePanel: stats, direction: 'below' },
  });
}

function buildMostConnected(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  });
  const top = api.addPanel({
    id: 'network-top-edges',
    component: 'network-top-edges',
    title: 'Top Edges',
    position: { referencePanel: graph, direction: 'right' },
  });
  api.addPanel({
    id: 'network-neighborhood',
    component: 'network-neighborhood',
    title: 'Neighborhood',
    position: { referencePanel: top, direction: 'within' },
    inactive: true,
  });
}

function buildConnectionPaths(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  });
  const path = api.addPanel({
    id: 'network-path-finder',
    component: 'network-path-finder',
    title: 'Path Finder',
    position: { referencePanel: graph, direction: 'right' },
  });
  api.addPanel({
    id: 'network-neighborhood',
    component: 'network-neighborhood',
    title: 'Neighborhood',
    position: { referencePanel: path, direction: 'below' },
  });
}

function buildEvolved(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'network-graph',
    component: 'network-graph',
    title: 'Network Graph',
  });
  const slider = api.addPanel({
    id: 'network-time-slider',
    component: 'network-time-slider',
    title: 'Time Slider',
    position: { referencePanel: graph, direction: 'below' },
  });
  api.addPanel({
    id: 'network-stats',
    component: 'network-stats',
    title: 'Network Stats',
    position: { referencePanel: slider, direction: 'right' },
  });
}
