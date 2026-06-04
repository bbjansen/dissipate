import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const INVESTIGATIONS_LIST_PANELS: PanelDefinition[] = [
  {
    id: 'investigation-list',
    title: 'Investigation List',
    description: 'Card list of all investigations with status, severity, and details',
    category: 'Data',
    icon: 'list',
    size: 'large',
  },
  {
    id: 'investigation-filters',
    title: 'Filters',
    description: 'Search, status, severity, and sort controls',
    category: 'Controls',
    icon: 'filter',
    size: 'medium',
  },
  {
    id: 'investigation-stats',
    title: 'Summary Stats',
    description: 'Overview statistics for all investigations',
    category: 'Overview',
    icon: 'bar-chart-3',
    size: 'medium',
  },
];

export const INVESTIGATIONS_LIST_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'needs-attention',
    name: 'What investigations need my attention?',
    description: 'Filters left, investigation list on the right.',
    icon: 'inbox',
    group: 'narrative',
  },
  {
    key: 'backlog-overview',
    name: "What's the case backlog overview?",
    description: 'Summary stats header with the investigation list below.',
    icon: 'bar-chart-3',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every investigations list panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const INVESTIGATIONS_LIST_DEFAULT_PRESET = 'needs-attention';

export const guestPanels: string[] = [];

export function buildInvestigationsListPreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'needs-attention':
      return buildNeedsAttention(api);
    case 'backlog-overview':
      return buildBacklog(api);
    case 'all-widgets':
      return buildAllWidgets(api, INVESTIGATIONS_LIST_PANELS);
    default:
      return buildNeedsAttention(api);
  }
}

function buildNeedsAttention(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'investigation-filters',
    component: 'investigation-filters',
    title: 'Filters',
  });
  api.addPanel({
    id: 'investigation-list',
    component: 'investigation-list',
    title: 'Investigation List',
    position: { referencePanel: filters, direction: 'right' },
  });
}

function buildBacklog(api: DockviewApi) {
  const stats = api.addPanel({
    id: 'investigation-stats',
    component: 'investigation-stats',
    title: 'Summary Stats',
  });
  api.addPanel({
    id: 'investigation-list',
    component: 'investigation-list',
    title: 'Investigation List',
    position: { referencePanel: stats, direction: 'below' },
  });
}
