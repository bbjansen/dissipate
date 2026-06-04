import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const ENTITY_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    description: 'Clickable co-occurrence table with type badges',
    category: 'Data',
    icon: 'link',
    size: 'medium',
  },
  {
    id: 'entity-graph',
    title: 'Co-occurrence Graph',
    description: 'Force-directed graph of co-occurring entities',
    category: 'Visualization',
    icon: 'share-2',
    size: 'large',
  },
  {
    id: 'entity-mentions',
    title: 'Mention Distribution',
    description: 'Horizontal bar chart of co-occurrence mention counts',
    category: 'Data',
    icon: 'bar-chart-2',
    size: 'medium',
  },
  {
    id: 'entity-tags',
    title: 'Entity Tag Cloud',
    description: 'Interactive word cloud sized by co-occurrence count',
    category: 'Visualization',
    icon: 'tag',
    size: 'small',
  },
  {
    id: 'entity-platforms',
    title: 'Platform Breakdown',
    description: 'Pie chart of account distribution by platform',
    category: 'Data',
    icon: 'pie-chart',
    size: 'small',
  },
  {
    id: 'entity-accounts',
    title: 'Top Mentioning Accounts',
    description: 'Accounts that mention this entity the most',
    category: 'Data',
    icon: 'users',
    size: 'medium',
  },
  {
    id: 'entity-sentiment',
    title: 'Sentiment Over Time',
    description: 'Stacked area chart of sentiment distribution from linked observations',
    category: 'Visualization',
    icon: 'activity',
    size: 'medium',
  },
  {
    id: 'entity-type-distribution',
    title: 'Co-occurring Types',
    description: 'Donut chart of entity type distribution among co-occurrences',
    category: 'Visualization',
    icon: 'pie-chart',
    size: 'small',
  },
];

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const ENTITY_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'what-connected-to',
    name: 'What is this entity connected to?',
    description: 'Graph hero, co-occurrences and type distribution alongside.',
    icon: 'share-2',
    group: 'narrative',
  },
  {
    key: 'who-talks-about-this',
    name: 'Who is talking about this?',
    description: 'Top mentioning accounts, platform split, mention counts.',
    icon: 'users',
    group: 'narrative',
  },
  {
    key: 'how-is-it-framed',
    name: 'How is this being framed?',
    description: 'Sentiment over time with tag cloud and entity context.',
    icon: 'message-circle',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every entity panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ENTITY_DETAIL_DEFAULT_PRESET = 'what-connected-to';

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['entity-cooccurrences', 'entity-mentions'];

export function buildEntityDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'what-connected-to':
      return buildWhatConnectedTo(api);
    case 'who-talks-about-this':
      return buildWhoTalksAbout(api);
    case 'how-is-it-framed':
      return buildHowFramed(api);
    case 'all-widgets':
      return buildAllWidgets(api, ENTITY_DETAIL_PANELS);
    default:
      return buildWhatConnectedTo(api);
  }
}

// -- What is this entity connected to? — graph hero (top), cooccurrences below
//    with type-distribution tabbed within it
function buildWhatConnectedTo(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Co-occurrence Graph',
  });

  const cooc = api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    position: { referencePanel: graph, direction: 'below' },
  });

  api.addPanel({
    id: 'entity-type-distribution',
    component: 'entity-type-distribution',
    title: 'Co-occurring Types',
    position: { referencePanel: cooc, direction: 'within' },
    inactive: true,
  });
}

// -- Who is talking about this? — accounts + platforms top, mentions below
function buildWhoTalksAbout(api: DockviewApi) {
  const accounts = api.addPanel({
    id: 'entity-accounts',
    component: 'entity-accounts',
    title: 'Top Mentioning Accounts',
  });

  api.addPanel({
    id: 'entity-platforms',
    component: 'entity-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: accounts, direction: 'right' },
  });

  api.addPanel({
    id: 'entity-mentions',
    component: 'entity-mentions',
    title: 'Mention Distribution',
    position: { referencePanel: accounts, direction: 'below' },
  });
}

// -- How is this being framed? — sentiment hero, tags below, cooccurrences right
function buildHowFramed(api: DockviewApi) {
  const sentiment = api.addPanel({
    id: 'entity-sentiment',
    component: 'entity-sentiment',
    title: 'Sentiment Over Time',
  });

  api.addPanel({
    id: 'entity-tags',
    component: 'entity-tags',
    title: 'Entity Tag Cloud',
    position: { referencePanel: sentiment, direction: 'below' },
  });

  api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    position: { referencePanel: sentiment, direction: 'right' },
  });
}
