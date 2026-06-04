import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const AUDIT_PANELS: PanelDefinition[] = [
  {
    id: 'audit-log',
    title: 'Audit Log',
    description: 'Paginated table of all audit entries with expandable JSON details',
    category: 'Audit',
    icon: 'list',
    size: 'large',
  },
  {
    id: 'audit-timeline',
    title: 'Activity Timeline',
    description: 'Area chart showing audit event frequency over time',
    category: 'Analytics',
    icon: 'activity',
    size: 'medium',
  },
  {
    id: 'audit-actions',
    title: 'Action Breakdown',
    description: 'Horizontal bar chart showing count of each action type',
    category: 'Analytics',
    icon: 'bar-chart-3',
    size: 'medium',
  },
  {
    id: 'audit-actors',
    title: 'Actor Activity',
    description: 'Bar chart showing top 10 most active actors',
    category: 'Analytics',
    icon: 'users',
    size: 'medium',
  },
];

export const AUDIT_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'what-happened',
    name: 'What happened?',
    description: 'Audit log hero with timeline and action breakdown.',
    icon: 'history',
    group: 'narrative',
  },
  {
    key: 'most-active',
    name: 'Who is most active?',
    description: 'Actor activity with drill-down log, actions and timeline.',
    icon: 'users',
    group: 'narrative',
  },
  {
    key: 'actions-dominate',
    name: 'What actions dominate?',
    description: 'Action breakdown with timeline, actors and drill-down log.',
    icon: 'bar-chart-3',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every audit panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const AUDIT_DEFAULT_PRESET = 'what-happened';

export const guestPanels: string[] = [];

export function buildAuditPreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'what-happened':
      return buildWhatHappened(api);
    case 'most-active':
      return buildMostActive(api);
    case 'actions-dominate':
      return buildActionsDominate(api);
    case 'all-widgets':
      return buildAllWidgets(api, AUDIT_PANELS);
    default:
      return buildWhatHappened(api);
  }
}

function buildWhatHappened(api: DockviewApi) {
  const log = api.addPanel({ id: 'audit-log', component: 'audit-log', title: 'Audit Log' });
  const timeline = api.addPanel({
    id: 'audit-timeline',
    component: 'audit-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: log, direction: 'right' },
  });
  api.addPanel({
    id: 'audit-actions',
    component: 'audit-actions',
    title: 'Action Breakdown',
    position: { referencePanel: timeline, direction: 'below' },
  });
}

function buildMostActive(api: DockviewApi) {
  const actors = api.addPanel({
    id: 'audit-actors',
    component: 'audit-actors',
    title: 'Actor Activity',
  });
  api.addPanel({
    id: 'audit-actions',
    component: 'audit-actions',
    title: 'Action Breakdown',
    position: { referencePanel: actors, direction: 'right' },
  });
  const timeline = api.addPanel({
    id: 'audit-timeline',
    component: 'audit-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: actors, direction: 'below' },
  });
  api.addPanel({
    id: 'audit-log',
    component: 'audit-log',
    title: 'Audit Log',
    position: { referencePanel: timeline, direction: 'right' },
  });
}

function buildActionsDominate(api: DockviewApi) {
  const actions = api.addPanel({
    id: 'audit-actions',
    component: 'audit-actions',
    title: 'Action Breakdown',
  });
  const timeline = api.addPanel({
    id: 'audit-timeline',
    component: 'audit-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: actions, direction: 'right' },
  });
  api.addPanel({
    id: 'audit-actors',
    component: 'audit-actors',
    title: 'Actor Activity',
    position: { referencePanel: timeline, direction: 'below' },
  });
  api.addPanel({
    id: 'audit-log',
    component: 'audit-log',
    title: 'Audit Log',
    position: { referencePanel: actions, direction: 'below' },
  });
}
