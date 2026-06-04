import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const ENTITIES_PANELS: PanelDefinition[] = [
  {
    id: 'entity-graph',
    title: 'Entity Graph',
    description: 'Force-directed graph of entity co-occurrence relationships',
    category: 'Visualization',
    icon: 'share-2',
    size: 'large',
  },
  {
    id: 'entity-table',
    title: 'Entity Table',
    description: 'Sortable, paginated table of all detected entities',
    category: 'Data',
    icon: 'table',
    size: 'large',
  },
];

export const ENTITIES_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'browse-entities',
    name: 'Browse entities',
    description: 'Sortable table with co-occurrence graph alongside.',
    icon: 'list',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every entities panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ENTITIES_DEFAULT_PRESET = 'browse-entities';

export const guestPanels: string[] = [];

export function buildEntitiesPreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'browse-entities':
      return buildBrowse(api);
    case 'all-widgets':
      return buildAllWidgets(api, ENTITIES_PANELS);
    default:
      return buildBrowse(api);
  }
}

function buildBrowse(api: DockviewApi) {
  const table = api.addPanel({
    id: 'entity-table',
    component: 'entity-table',
    title: 'Entity Table',
  });
  api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Entity Graph',
    position: { referencePanel: table, direction: 'right' },
  });
}
