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

export const ACTIVITY_PANELS: PanelDefinition[] = [
  {
    id: 'activity-feed',
    title: 'Intelligence Feed',
    description: 'Real-time scrollable feed of LLM enrichment findings',
    category: 'Feed',
    icon: 'list',
    size: 'large',
  },
  {
    id: 'narrative-timeline',
    title: 'Narrative Timeline',
    description: 'Stacked area chart of narrative categories over time',
    category: 'Narrative',
    icon: 'activity',
    size: 'large',
  },
  {
    id: 'threat-gauge',
    title: 'Threat Level Gauge',
    description: 'Donut chart of threat level distribution with flagged percentage',
    category: 'Threat',
    icon: 'gauge',
    size: 'small',
  },
  {
    id: 'tactic-heatmap',
    title: 'Tactic Heatmap',
    description: 'Co-occurrence matrix of manipulation tactics',
    category: 'Tactic',
    icon: 'grid',
    size: 'large',
  },
  {
    id: 'entity-cooccurrence',
    title: 'Entity Co-occurrence',
    description: 'Mini graph of top co-occurring entities from enrichment',
    category: 'Entity',
    icon: 'share-2',
    size: 'medium',
  },
  {
    id: 'threat-map',
    title: 'Threat Map',
    description: 'Geographic distribution of observations by inferred region',
    category: 'Threat',
    icon: 'globe',
    size: 'large',
  },
  {
    id: 'pipeline-kanban',
    title: 'Analysis Pipeline',
    description: 'Observation flow through detection stages as a kanban board',
    category: 'Pipeline',
    icon: 'factory',
    size: 'large',
  },
  {
    id: 'narrative-categories',
    title: 'Narrative Categories',
    description: 'Donut chart showing narrative category distribution',
    category: 'Narrative',
    icon: 'pie-chart',
    size: 'small',
  },
  {
    id: 'threat-levels',
    title: 'Threat Levels',
    description: 'Stacked bar showing threat level distribution with counts',
    category: 'Threat',
    icon: 'bar-chart-2',
    size: 'small',
  },
  {
    id: 'tactic-frequency',
    title: 'Tactic Frequency',
    description: 'Horizontal bar chart of top manipulation tactics by occurrence',
    category: 'Tactic',
    icon: 'bar-chart-3',
    size: 'small',
  },
  {
    id: 'emotional-valence',
    title: 'Emotional Valence',
    description: 'Sentiment scoring across recent observations',
    category: 'Narrative',
    icon: 'smile',
    size: 'small',
  },
];

export const ACTIVITY_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'whats-happening-now',
    name: "What's happening right now?",
    description: 'Feed hero with threat, tactic and narrative summaries.',
    icon: 'activity',
    group: 'narrative',
  },
  {
    key: 'narratives-evolving',
    name: 'How are narratives evolving?',
    description: 'Timeline hero with narrative and tactic context.',
    icon: 'git-branch',
    group: 'narrative',
  },
  {
    key: 'where-is-threat',
    name: 'Where is the threat coming from?',
    description: 'Geographic map with threat and tactic summaries.',
    icon: 'globe',
    group: 'narrative',
  },
  {
    key: 'pipeline-healthy',
    name: 'Is the analysis pipeline healthy?',
    description: 'Kanban pipeline with feed and threat gauge.',
    icon: 'factory',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every activity panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ACTIVITY_DEFAULT_PRESET = 'whats-happening-now';

export const guestPanels: string[] = [];

export function buildActivityPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'whats-happening-now':
      return buildWhatsHappeningNow(api);
    case 'narratives-evolving':
      return buildNarrativesEvolving(api);
    case 'where-is-threat':
      return buildWhereIsThreat(api);
    case 'pipeline-healthy':
      return buildPipelineHealthy(api);
    case 'all-widgets':
      return buildAllWidgets(api, ACTIVITY_PANELS);
    default:
      return buildWhatsHappeningNow(api);
  }
}

function buildWhatsHappeningNow(api: DockviewApi) {
  const feed = api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
  });
  const gauge = api.addPanel({
    id: 'threat-gauge',
    component: 'threat-gauge',
    title: 'Threat Level Gauge',
    position: { referencePanel: feed, direction: 'right' },
  });
  const levels = api.addPanel({
    id: 'threat-levels',
    component: 'threat-levels',
    title: 'Threat Levels',
    position: { referencePanel: gauge, direction: 'below' },
  });
  const tactic = api.addPanel({
    id: 'tactic-frequency',
    component: 'tactic-frequency',
    title: 'Tactic Frequency',
    position: { referencePanel: levels, direction: 'below' },
  });
  api.addPanel({
    id: 'narrative-categories',
    component: 'narrative-categories',
    title: 'Narrative Categories',
    position: { referencePanel: tactic, direction: 'below' },
  });
}

function buildNarrativesEvolving(api: DockviewApi) {
  const timeline = api.addPanel({
    id: 'narrative-timeline',
    component: 'narrative-timeline',
    title: 'Narrative Timeline',
  });
  const cats = api.addPanel({
    id: 'narrative-categories',
    component: 'narrative-categories',
    title: 'Narrative Categories',
    position: { referencePanel: timeline, direction: 'below' },
  });
  api.addPanel({
    id: 'tactic-heatmap',
    component: 'tactic-heatmap',
    title: 'Tactic Heatmap',
    position: { referencePanel: cats, direction: 'within' },
    inactive: true,
  });
  api.addPanel({
    id: 'tactic-frequency',
    component: 'tactic-frequency',
    title: 'Tactic Frequency',
    position: { referencePanel: cats, direction: 'right' },
  });
  api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
    position: { referencePanel: cats, direction: 'right' },
  });
}

function buildWhereIsThreat(api: DockviewApi) {
  const map = api.addPanel({ id: 'threat-map', component: 'threat-map', title: 'Threat Map' });
  const gauge = api.addPanel({
    id: 'threat-gauge',
    component: 'threat-gauge',
    title: 'Threat Level Gauge',
    position: { referencePanel: map, direction: 'right' },
  });
  const levels = api.addPanel({
    id: 'threat-levels',
    component: 'threat-levels',
    title: 'Threat Levels',
    position: { referencePanel: gauge, direction: 'below' },
  });
  api.addPanel({
    id: 'tactic-frequency',
    component: 'tactic-frequency',
    title: 'Tactic Frequency',
    position: { referencePanel: levels, direction: 'below' },
  });
}

function buildPipelineHealthy(api: DockviewApi) {
  const kanban = api.addPanel({
    id: 'pipeline-kanban',
    component: 'pipeline-kanban',
    title: 'Analysis Pipeline',
  });
  const gauge = api.addPanel({
    id: 'threat-gauge',
    component: 'threat-gauge',
    title: 'Threat Level Gauge',
    position: { referencePanel: kanban, direction: 'below' },
  });
  api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
    position: { referencePanel: gauge, direction: 'right' },
  });
}
