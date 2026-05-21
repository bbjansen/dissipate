import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const CAMPAIGNS_PANELS: PanelDefinition[] = [
  {
    id: 'campaign-filters',
    title: 'Filters',
    description: 'Status, platform, score range, date, coordination type, and bookmark filters',
    category: 'Controls',
    icon: 'M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z',
  },
  {
    id: 'campaign-list',
    title: 'Campaign List',
    description: 'Sortable list of detected campaigns with bulk actions',
    category: 'Campaigns',
    icon: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  },
  {
    id: 'campaign-bubbles',
    title: 'Bubble View',
    description: 'Interactive bubble constellation sized by observations, colored by score',
    category: 'Campaigns',
    icon: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75a2.25 2.25 0 114.5 0 2.25 2.25 0 01-4.5 0z',
  },
  {
    id: 'campaign-tactic-matrix',
    title: 'Tactic Matrix',
    description: 'Heatmap of coordination types vs platforms showing campaign overlap',
    category: 'Analysis',
    icon: 'M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h1.5C5.496 19.5 6 18.996 6 18.375m-2.625 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-1.5A1.125 1.125 0 0118 18.375M20.625 4.5H3.375m17.25 0c.621 0 1.125.504 1.125 1.125M20.625 4.5h-1.5C18.504 4.5 18 5.004 18 5.625m3.75 0v1.5c0 .621-.504 1.125-1.125 1.125M3.375 4.5c-.621 0-1.125.504-1.125 1.125M3.375 4.5h1.5C5.496 4.5 6 5.004 6 5.625m-2.625 0v1.5c0 .621.504 1.125 1.125 1.125m0 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m1.5-3.75C5.496 8.25 6 7.746 6 7.125v-1.5M4.875 8.25C5.496 8.25 6 8.754 6 9.375v1.5c0 .621-.504 1.125-1.125 1.125m1.5 0h12m-12 0v-1.5c0-.621.504-1.125 1.125-1.125m12 1.5v1.5m0-1.5c0-.621-.504-1.125-1.125-1.125m1.125 2.625c0 .621-.504 1.125-1.125 1.125',
  },
  {
    id: 'campaign-coordination-radar',
    title: 'Coordination Radar',
    description: 'Radar chart showing distribution of coordination types across campaigns',
    category: 'Analysis',
    icon: 'M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0020.25 18V6A2.25 2.25 0 0018 3.75H6A2.25 2.25 0 003.75 6v12A2.25 2.25 0 006 20.25z',
  },
  {
    id: 'campaign-deep-analysis',
    title: 'Deep Analysis',
    description: 'LLM-generated narrative analysis with tactics, confidence, and recommended actions',
    category: 'Analysis',
    icon: 'M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5',
  },
]

// ---------------------------------------------------------------------------
// Layout presets — 3 configurations
// ---------------------------------------------------------------------------

export const CAMPAIGNS_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'list',
    name: 'List',
    description: 'Default campaign list view with header, filters, and campaigns',
    icon: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  },
  {
    key: 'analysis',
    name: 'Analysis',
    description: 'Filters prominent on the left with campaign list on the right',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'compact',
    name: 'Compact',
    description: 'Minimal view with just the campaign list',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
  {
    key: 'constellation',
    name: 'Constellation',
    description: 'Bubble visualization with filters sidebar',
    icon: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75a2.25 2.25 0 114.5 0 2.25 2.25 0 01-4.5 0z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['campaign-list', 'campaign-filters']

export function buildCampaignsPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'list':
      return buildList(api)
    case 'analysis':
      return buildAnalysis(api)
    case 'compact':
      return buildCompact(api)
    case 'constellation':
      return buildConstellation(api)
    default:
      return buildList(api)
  }
}

// -- List: Filters on top, campaign list below
function buildList(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'campaign-filters',
    component: 'campaign-filters',
    title: 'Filters',
  })
  api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: filters, direction: 'below' },
  })
}

// -- Analysis: Filters left (25%), campaign list center (40%), matrix + radar right (35%)
function buildAnalysis(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'campaign-filters',
    component: 'campaign-filters',
    title: 'Filters',
  })
  const list = api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: filters, direction: 'right' },
  })
  const matrix = api.addPanel({
    id: 'campaign-tactic-matrix',
    component: 'campaign-tactic-matrix',
    title: 'Tactic Matrix',
    position: { referencePanel: list, direction: 'right' },
  })
  const radar = api.addPanel({
    id: 'campaign-coordination-radar',
    component: 'campaign-coordination-radar',
    title: 'Coordination Radar',
    position: { referencePanel: matrix, direction: 'below' },
  })
  api.addPanel({
    id: 'campaign-deep-analysis',
    component: 'campaign-deep-analysis',
    title: 'Deep Analysis',
    position: { referencePanel: radar, direction: 'within' },
    inactive: true,
  })
}

// -- Compact: Just the campaign list
function buildCompact(api: DockviewApi) {
  api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
  })
}

// -- Constellation: Filters left sidebar (30%), bubble view right (70%)
function buildConstellation(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'campaign-filters',
    component: 'campaign-filters',
    title: 'Filters',
  })
  api.addPanel({
    id: 'campaign-bubbles',
    component: 'campaign-bubbles',
    title: 'Bubble View',
    position: { referencePanel: filters, direction: 'right' },
  })
}
