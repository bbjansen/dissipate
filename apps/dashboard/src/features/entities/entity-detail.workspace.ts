import type { DockviewApi } from 'dockview-react'
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const ENTITY_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'entity-header',
    title: 'Entity Header',
    description: 'Entity name, type badge, stats, and aliases',
    category: 'Overview',
    icon: 'M12 2L22 8.5V15.5L12 22L2 15.5V8.5L12 2z',
  },
  {
    id: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    description: 'Clickable co-occurrence table with type badges',
    category: 'Data',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
  {
    id: 'entity-graph',
    title: 'Co-occurrence Graph',
    description: 'Force-directed graph of co-occurring entities',
    category: 'Visualization',
    icon: 'M12 2v4m0 12v4m-7.07-2.93l2.83-2.83m8.48-8.48l2.83-2.83M2 12h4m12 0h4m-2.93 7.07l-2.83-2.83M6.76 6.76L3.93 3.93',
  },
  {
    id: 'entity-mentions',
    title: 'Mention Distribution',
    description: 'Horizontal bar chart of co-occurrence mention counts',
    category: 'Data',
    icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  },
  {
    id: 'entity-tags',
    title: 'Entity Tag Cloud',
    description: 'Interactive word cloud sized by co-occurrence count',
    category: 'Visualization',
    icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
  },
  {
    id: 'entity-platforms',
    title: 'Platform Breakdown',
    description: 'Pie chart of account distribution by platform',
    category: 'Data',
    icon: 'M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'entity-accounts',
    title: 'Top Mentioning Accounts',
    description: 'Accounts that mention this entity the most',
    category: 'Data',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    id: 'entity-sentiment',
    title: 'Sentiment Over Time',
    description: 'Stacked area chart of sentiment distribution from linked observations',
    category: 'Visualization',
    icon: 'M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5',
  },
  {
    id: 'entity-type-distribution',
    title: 'Co-occurring Types',
    description: 'Donut chart of entity type distribution among co-occurrences',
    category: 'Visualization',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6zM13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const ENTITY_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'overview',
    name: 'Overview',
    description:
      'Header top, graph + co-occurrences side by side, mentions below, tags + platforms + accounts bottom row',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
  {
    key: 'graph-focus',
    name: 'Graph Focus',
    description:
      'Graph hero panel, co-occurrences + accounts in right sidebar',
    icon: 'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5a2.25 2.25 0 002.25-2.25V5.25a2.25 2.25 0 00-2.25-2.25H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z',
  },
  {
    key: 'data-view',
    name: 'Data View',
    description:
      'Co-occurrences + mentions + accounts all visible, graph tabbed',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildEntityDetailPreset(
  api: DockviewApi,
  presetKey: string,
) {
  switch (presetKey) {
    case 'overview':
      return buildOverview(api)
    case 'graph-focus':
      return buildGraphFocus(api)
    case 'data-view':
      return buildDataView(api)
    default:
      return buildOverview(api)
  }
}

// -- Overview: header top, graph + cooccurrences side by side, mentions below,
//    tags + platforms + accounts bottom row
function buildOverview(api: DockviewApi) {
  const header = api.addPanel({
    id: 'entity-header',
    component: 'entity-header',
    title: 'Entity Header',
  })

  const graph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Co-occurrence Graph',
    position: { referencePanel: header, direction: 'below' },
  })

  api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    position: { referencePanel: graph, direction: 'right' },
  })

  const mentions = api.addPanel({
    id: 'entity-mentions',
    component: 'entity-mentions',
    title: 'Mention Distribution',
    position: { referencePanel: graph, direction: 'below' },
  })

  const sentiment = api.addPanel({
    id: 'entity-sentiment',
    component: 'entity-sentiment',
    title: 'Sentiment Over Time',
    position: { referencePanel: mentions, direction: 'below' },
  })

  api.addPanel({
    id: 'entity-type-distribution',
    component: 'entity-type-distribution',
    title: 'Co-occurring Types',
    position: { referencePanel: sentiment, direction: 'right' },
  })

  const tags = api.addPanel({
    id: 'entity-tags',
    component: 'entity-tags',
    title: 'Entity Tag Cloud',
    position: { referencePanel: sentiment, direction: 'below' },
  })

  api.addPanel({
    id: 'entity-platforms',
    component: 'entity-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: tags, direction: 'right' },
  })

  api.addPanel({
    id: 'entity-accounts',
    component: 'entity-accounts',
    title: 'Top Mentioning Accounts',
    position: { referencePanel: tags, direction: 'right' },
  })
}

// -- Graph Focus: graph hero, cooccurrences + accounts right sidebar
function buildGraphFocus(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Co-occurrence Graph',
  })

  api.addPanel({
    id: 'entity-header',
    component: 'entity-header',
    title: 'Entity Header',
    position: { referencePanel: graph, direction: 'within' },
    inactive: true,
  })

  const cooc = api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    position: { referencePanel: graph, direction: 'right' },
  })

  api.addPanel({
    id: 'entity-accounts',
    component: 'entity-accounts',
    title: 'Top Mentioning Accounts',
    position: { referencePanel: cooc, direction: 'below' },
  })
}

// -- Data View: cooccurrences + mentions + accounts all visible, graph tabbed
function buildDataView(api: DockviewApi) {
  const cooc = api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
  })

  api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Co-occurrence Graph',
    position: { referencePanel: cooc, direction: 'within' },
    inactive: true,
  })

  const mentions = api.addPanel({
    id: 'entity-mentions',
    component: 'entity-mentions',
    title: 'Mention Distribution',
    position: { referencePanel: cooc, direction: 'right' },
  })

  api.addPanel({
    id: 'entity-tags',
    component: 'entity-tags',
    title: 'Entity Tag Cloud',
    position: { referencePanel: mentions, direction: 'within' },
    inactive: true,
  })

  const accounts = api.addPanel({
    id: 'entity-accounts',
    component: 'entity-accounts',
    title: 'Top Mentioning Accounts',
    position: { referencePanel: cooc, direction: 'below' },
  })

  api.addPanel({
    id: 'entity-platforms',
    component: 'entity-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: accounts, direction: 'right' },
  })

  const sentiment = api.addPanel({
    id: 'entity-sentiment',
    component: 'entity-sentiment',
    title: 'Sentiment Over Time',
    position: { referencePanel: accounts, direction: 'below' },
  })

  api.addPanel({
    id: 'entity-type-distribution',
    component: 'entity-type-distribution',
    title: 'Co-occurring Types',
    position: { referencePanel: sentiment, direction: 'right' },
  })

  api.addPanel({
    id: 'entity-header',
    component: 'entity-header',
    title: 'Entity Header',
    position: { referencePanel: accounts, direction: 'within' },
    inactive: true,
  })
}
