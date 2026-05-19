import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const ACTIVITY_PANELS: PanelDefinition[] = [
  {
    id: 'activity-feed',
    title: 'Intelligence Feed',
    description: 'Real-time scrollable feed of LLM enrichment findings',
    category: 'Feed',
    icon: 'M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 01-2.25 2.25M16.5 7.5V18a2.25 2.25 0 002.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 002.25 2.25h13.5M6 7.5h3v3H6v-3z',
  },
  {
    id: 'narrative-timeline',
    title: 'Narrative Timeline',
    description: 'Stacked area chart of narrative categories over time',
    category: 'Analytics',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'threat-gauge',
    title: 'Threat Level Gauge',
    description: 'Donut chart of threat level distribution with flagged percentage',
    category: 'Analytics',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    id: 'tactic-heatmap',
    title: 'Tactic Heatmap',
    description: 'Co-occurrence matrix of manipulation tactics',
    category: 'Analytics',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
  {
    id: 'entity-cooccurrence',
    title: 'Entity Co-occurrence',
    description: 'Mini graph of top co-occurring entities from enrichment',
    category: 'Analytics',
    icon: 'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9',
  },
  {
    id: 'threat-map',
    title: 'Threat Map',
    description: 'Geographic distribution of observations by inferred region',
    category: 'Analytics',
    icon: 'M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418',
  },
  {
    id: 'pipeline-kanban',
    title: 'Analysis Pipeline',
    description: 'Observation flow through detection stages as a kanban board',
    category: 'Pipeline',
    icon: 'M9 4.5v15m6-15v15m-10.875 0h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125z',
  },
  {
    id: 'narrative-categories',
    title: 'Narrative Categories',
    description: 'Donut chart showing narrative category distribution',
    category: 'Analytics',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z',
  },
  {
    id: 'threat-levels',
    title: 'Threat Levels',
    description: 'Stacked bar showing threat level distribution with counts',
    category: 'Analytics',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    id: 'tactic-frequency',
    title: 'Tactic Frequency',
    description: 'Horizontal bar chart of top manipulation tactics by occurrence',
    category: 'Analytics',
    icon: 'M3 4.5h14.25M3 9h9.75M3 13.5h9.75m4.5-4.5v12m0 0l-3.75-3.75M17.25 21L21 17.25',
  },
  {
    id: 'emotional-valence',
    title: 'Emotional Valence',
    description: 'Donut chart of emotional valence distribution across findings',
    category: 'Analytics',
    icon: 'M15.182 15.182a4.5 4.5 0 01-6.364 0M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75zm-.375 0h.008v.015h-.008V9.75zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75zm-.375 0h.008v.015h-.008V9.75z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets — 3 configurations
// ---------------------------------------------------------------------------

export const ACTIVITY_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'monitor',
    name: 'Monitor',
    description: 'Feed hero left 60%, charts right 40%, threat map and kanban bottom',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'analysis',
    name: 'Analysis',
    description: 'Charts and threat map dominant, feed in sidebar',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    key: 'pipeline',
    name: 'Pipeline',
    description: 'Kanban hero, feed below, charts tabbed with threat map',
    icon: 'M9 4.5v15m6-15v15m-10.875 0h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildActivityPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'monitor':
      return buildMonitor(api)
    case 'analysis':
      return buildAnalysis(api)
    case 'pipeline':
      return buildPipeline(api)
    default:
      return buildMonitor(api)
  }
}

// -- Monitor: Feed left, 4 charts in 2x2 right, threat map + kanban bottom
function buildMonitor(api: DockviewApi) {
  const feed = api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
  })

  const narrative = api.addPanel({
    id: 'narrative-timeline',
    component: 'narrative-timeline',
    title: 'Narrative Timeline',
    position: { referencePanel: feed, direction: 'right' },
  })

  const threat = api.addPanel({
    id: 'threat-gauge',
    component: 'threat-gauge',
    title: 'Threat Level',
    position: { referencePanel: narrative, direction: 'right' },
  })

  api.addPanel({
    id: 'tactic-heatmap',
    component: 'tactic-heatmap',
    title: 'Tactic Heatmap',
    position: { referencePanel: narrative, direction: 'below' },
  })

  api.addPanel({
    id: 'entity-cooccurrence',
    component: 'entity-cooccurrence',
    title: 'Entity Co-occurrence',
    position: { referencePanel: threat, direction: 'below' },
  })

  const threatMap = api.addPanel({
    id: 'threat-map',
    component: 'threat-map',
    title: 'Threat Map',
    position: { referencePanel: feed, direction: 'below' },
  })

  api.addPanel({
    id: 'pipeline-kanban',
    component: 'pipeline-kanban',
    title: 'Analysis Pipeline',
    position: { referencePanel: threatMap, direction: 'right' },
  })
}

// -- Analysis: Enrichment analytics dominant, feed in sidebar
function buildAnalysis(api: DockviewApi) {
  // Top-left: narrative categories donut
  const narrativePanel = api.addPanel({
    id: 'narrative-categories',
    component: 'narrative-categories',
    title: 'Narrative Categories',
  })

  // Top-right (tabbed): emotional valence + threat levels
  const emotionalPanel = api.addPanel({
    id: 'emotional-valence',
    component: 'emotional-valence',
    title: 'Emotional Valence',
    position: { referencePanel: narrativePanel, direction: 'right' },
  })

  api.addPanel({
    id: 'threat-levels',
    component: 'threat-levels',
    title: 'Threat Levels',
    position: { referencePanel: emotionalPanel, direction: 'within' },
    inactive: true,
  })

  // Bottom-left: tactic frequency bar chart
  const tacticPanel = api.addPanel({
    id: 'tactic-frequency',
    component: 'tactic-frequency',
    title: 'Tactic Frequency',
    position: { referencePanel: narrativePanel, direction: 'below' },
  })

  // Bottom-center: narrative timeline + threat map tabbed
  const narrative = api.addPanel({
    id: 'narrative-timeline',
    component: 'narrative-timeline',
    title: 'Narrative Timeline',
    position: { referencePanel: tacticPanel, direction: 'right' },
  })

  api.addPanel({
    id: 'threat-map',
    component: 'threat-map',
    title: 'Threat Map',
    position: { referencePanel: narrative, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'tactic-heatmap',
    component: 'tactic-heatmap',
    title: 'Tactic Heatmap',
    position: { referencePanel: narrative, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'entity-cooccurrence',
    component: 'entity-cooccurrence',
    title: 'Entity Co-occurrence',
    position: { referencePanel: narrative, direction: 'within' },
    inactive: true,
  })

  // Right sidebar: feed + pipeline
  const feed = api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
    position: { referencePanel: narrativePanel, direction: 'right' },
  })

  api.addPanel({
    id: 'pipeline-kanban',
    component: 'pipeline-kanban',
    title: 'Analysis Pipeline',
    position: { referencePanel: feed, direction: 'below' },
  })
}

// -- Pipeline: Kanban hero, feed below, charts tabbed right
function buildPipeline(api: DockviewApi) {
  const kanban = api.addPanel({
    id: 'pipeline-kanban',
    component: 'pipeline-kanban',
    title: 'Analysis Pipeline',
  })

  const narrative = api.addPanel({
    id: 'narrative-timeline',
    component: 'narrative-timeline',
    title: 'Narrative Timeline',
    position: { referencePanel: kanban, direction: 'right' },
  })

  api.addPanel({
    id: 'threat-gauge',
    component: 'threat-gauge',
    title: 'Threat Level',
    position: { referencePanel: narrative, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'threat-map',
    component: 'threat-map',
    title: 'Threat Map',
    position: { referencePanel: narrative, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'activity-feed',
    component: 'activity-feed',
    title: 'Intelligence Feed',
    position: { referencePanel: kanban, direction: 'below' },
  })
}
