import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const ACCOUNTS_PANELS: PanelDefinition[] = [
  {
    id: 'account-table',
    title: 'Account Table',
    description: 'Sortable, paginated table of all detected accounts',
    category: 'Data',
    icon: 'table',
    size: 'large',
  },
  {
    id: 'account-scatter-plot',
    title: 'Risk Scatter Plot',
    description: 'Automation vs coordination scatter with platform coloring',
    category: 'Visualization',
    icon: 'scatter-chart',
    size: 'large',
  },
  {
    id: 'score-heatmap',
    title: 'Score Heatmap',
    description: 'Score distribution heatmap with risk quadrants',
    category: 'Visualization',
    icon: 'grid',
    size: 'large',
  },
  {
    id: 'account-filters',
    title: 'Filters',
    description: 'Search, score thresholds, platform, and sort controls',
    category: 'Controls',
    icon: 'filter',
    size: 'medium',
  },
];

export const ACCOUNTS_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'browse-accounts',
    name: 'Browse accounts',
    description: 'Filters left, sortable account table on the right.',
    icon: 'list',
    group: 'narrative',
  },
  {
    key: 'risk-distribution',
    name: "What's the risk distribution?",
    description: 'Scatter plot, score heatmap and filtered drill-down table.',
    icon: 'bar-chart-2',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every accounts panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ACCOUNTS_DEFAULT_PRESET = 'browse-accounts';

export const guestPanels: string[] = [];

export function buildAccountsPreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'browse-accounts':
      return buildBrowse(api);
    case 'risk-distribution':
      return buildRisk(api);
    case 'all-widgets':
      return buildAllWidgets(api, ACCOUNTS_PANELS);
    default:
      return buildBrowse(api);
  }
}

function buildBrowse(api: DockviewApi) {
  const table = api.addPanel({
    id: 'account-table',
    component: 'account-table',
    title: 'Account Table',
  });
  // Filters are a narrow control rail; without the size hint dockview
  // splits 50/50 and starves the table of the width it needs.
  api.addPanel({
    id: 'account-filters',
    component: 'account-filters',
    title: 'Filters',
    position: { referencePanel: table, direction: 'left' },
    initialWidth: 340,
  });
}

function buildRisk(api: DockviewApi) {
  const scatter = api.addPanel({
    id: 'account-scatter-plot',
    component: 'account-scatter-plot',
    title: 'Risk Scatter Plot',
  });
  api.addPanel({
    id: 'score-heatmap',
    component: 'score-heatmap',
    title: 'Score Heatmap',
    position: { referencePanel: scatter, direction: 'right' },
  });
  const table = api.addPanel({
    id: 'account-table',
    component: 'account-table',
    title: 'Account Table',
    position: { referencePanel: scatter, direction: 'below' },
  });
  api.addPanel({
    id: 'account-filters',
    component: 'account-filters',
    title: 'Filters',
    position: { referencePanel: table, direction: 'right' },
  });
}
