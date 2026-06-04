import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

export const INVESTIGATION_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'evidence-board',
    title: 'Evidence Board',
    description: 'Evidence items grouped by type with pin and remove actions',
    category: 'Evidence',
    icon: 'folder-search',
    size: 'large',
  },
  {
    id: 'investigation-notes',
    title: 'Notes',
    description: 'Analyst notes with author attribution and timestamps',
    category: 'Documentation',
    icon: 'pencil-line',
    size: 'large',
  },
  {
    id: 'investigation-timeline',
    title: 'Timeline',
    description: 'Chronological feed of items and notes added to the investigation',
    category: 'Evidence',
    icon: 'history',
    size: 'medium',
  },
  {
    id: 'investigation-summary',
    title: 'Summary',
    description: 'Severity, evidence breakdown, top labels, date range, and analyst activity',
    category: 'Overview',
    icon: 'eye',
    size: 'medium',
  },
  {
    id: 'investigation-actions',
    title: 'Actions',
    description: 'Close, export, or archive the investigation',
    category: 'Action',
    icon: 'settings',
    size: 'small',
  },
];

export const INVESTIGATION_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'evidence-gathered',
    name: 'What evidence have we gathered?',
    description: 'Evidence board hero with notes and timeline alongside.',
    icon: 'folder-search',
    group: 'narrative',
  },
  {
    key: 'case-overview',
    name: "What's the case overview?",
    description: 'Summary header, timeline and actions for orientation.',
    icon: 'eye',
    group: 'narrative',
  },
  {
    key: 'write-up',
    name: 'Write up the findings',
    description: 'Notes hero with evidence board and summary as references.',
    icon: 'pencil-line',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every investigation panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const INVESTIGATION_DETAIL_DEFAULT_PRESET = 'evidence-gathered';

export function buildInvestigationDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'evidence-gathered':
      return buildEvidenceGathered(api);
    case 'case-overview':
      return buildCaseOverview(api);
    case 'write-up':
      return buildWriteUp(api);
    case 'all-widgets':
      return buildAllWidgets(api, INVESTIGATION_DETAIL_PANELS);
    default:
      return buildEvidenceGathered(api);
  }
}

function buildEvidenceGathered(api: DockviewApi) {
  const evidence = api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
  });
  const notes = api.addPanel({
    id: 'investigation-notes',
    component: 'investigation-notes',
    title: 'Notes',
    position: { referencePanel: evidence, direction: 'right' },
  });
  api.addPanel({
    id: 'investigation-timeline',
    component: 'investigation-timeline',
    title: 'Timeline',
    position: { referencePanel: notes, direction: 'within' },
    inactive: true,
  });
}

function buildCaseOverview(api: DockviewApi) {
  const summary = api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
  });
  api.addPanel({
    id: 'investigation-timeline',
    component: 'investigation-timeline',
    title: 'Timeline',
    position: { referencePanel: summary, direction: 'below' },
  });
  api.addPanel({
    id: 'investigation-actions',
    component: 'investigation-actions',
    title: 'Actions',
    position: { referencePanel: summary, direction: 'right' },
  });
}

function buildWriteUp(api: DockviewApi) {
  const notes = api.addPanel({
    id: 'investigation-notes',
    component: 'investigation-notes',
    title: 'Notes',
  });
  api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
    position: { referencePanel: notes, direction: 'right' },
  });
  api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
    position: { referencePanel: notes, direction: 'below' },
  });
}
