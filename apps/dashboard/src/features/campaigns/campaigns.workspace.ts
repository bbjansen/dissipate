import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const CAMPAIGNS_PANELS: PanelDefinition[] = [
  {
    id: 'campaign-filters',
    title: 'Filters',
    description: 'Status, platform, score range, date, coordination type, and bookmark filters',
    category: 'Controls',
    icon: 'filter',
    size: 'medium',
  },
  {
    id: 'campaign-list',
    title: 'Campaign List',
    description: 'Sortable list of detected campaigns with bulk actions',
    category: 'Data',
    icon: 'list',
    size: 'large',
  },
  {
    id: 'campaign-bubbles',
    title: 'Bubble View',
    description: 'Interactive bubble constellation sized by observations, colored by score',
    category: 'Visualization',
    icon: 'circle',
    size: 'large',
  },
  {
    id: 'campaign-tactic-matrix',
    title: 'Tactic Matrix',
    description: 'Heatmap of coordination types vs platforms showing campaign overlap',
    category: 'Visualization',
    icon: 'grid',
    size: 'medium',
  },
  {
    id: 'campaign-coordination-radar',
    title: 'Coordination Radar',
    description: 'Radar chart showing distribution of coordination types across campaigns',
    category: 'Visualization',
    icon: 'radar',
    size: 'medium',
  },
  {
    id: 'campaign-deep-analysis',
    title: 'Deep Analysis',
    description:
      'LLM-generated narrative analysis with tactics, confidence, and recommended actions',
    category: 'Analysis',
    icon: 'sparkles',
    size: 'large',
  },
];

export const CAMPAIGNS_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'what-campaigns-exist',
    name: 'What campaigns exist?',
    description: 'Filters left, campaign list on the right.',
    icon: 'list',
    group: 'narrative',
  },
  {
    key: 'campaign-landscape',
    name: "What's the campaign landscape?",
    description: 'Bubble constellation with drill-down list and deep analysis.',
    icon: 'circle',
    group: 'narrative',
  },
  {
    key: 'tactics-dominate',
    name: 'What tactics dominate?',
    description: 'Tactic matrix and coordination radar with drill-down list.',
    icon: 'crosshair',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every campaigns panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const CAMPAIGNS_DEFAULT_PRESET = 'what-campaigns-exist';

export const guestPanels: string[] = [];

export function buildCampaignsPreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'what-campaigns-exist':
      return buildWhatExist(api);
    case 'campaign-landscape':
      return buildLandscape(api);
    case 'tactics-dominate':
      return buildTactics(api);
    case 'all-widgets':
      return buildAllWidgets(api, CAMPAIGNS_PANELS);
    default:
      return buildWhatExist(api);
  }
}

function buildWhatExist(api: DockviewApi) {
  const list = api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
  });
  // Filters are a narrow control rail; without the size hint dockview
  // splits 50/50 and starves the list of the width it needs.
  api.addPanel({
    id: 'campaign-filters',
    component: 'campaign-filters',
    title: 'Filters',
    position: { referencePanel: list, direction: 'left' },
    initialWidth: 340,
  });
}

function buildLandscape(api: DockviewApi) {
  const bubbles = api.addPanel({
    id: 'campaign-bubbles',
    component: 'campaign-bubbles',
    title: 'Bubble View',
  });
  const list = api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: bubbles, direction: 'right' },
  });
  api.addPanel({
    id: 'campaign-deep-analysis',
    component: 'campaign-deep-analysis',
    title: 'Deep Analysis',
    position: { referencePanel: list, direction: 'below' },
  });
}

function buildTactics(api: DockviewApi) {
  const matrix = api.addPanel({
    id: 'campaign-tactic-matrix',
    component: 'campaign-tactic-matrix',
    title: 'Tactic Matrix',
  });
  api.addPanel({
    id: 'campaign-coordination-radar',
    component: 'campaign-coordination-radar',
    title: 'Coordination Radar',
    position: { referencePanel: matrix, direction: 'within' },
    inactive: true,
  });
  api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: matrix, direction: 'right' },
  });
}
