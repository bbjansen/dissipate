import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const CAMPAIGNS_PANELS: PanelDefinition[] = [
  {
    id: 'campaign-header',
    title: 'Campaign Header',
    description: 'Title bar with campaign count, threat legend, and export',
    category: 'Overview',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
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
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildCampaignsPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'list':
      return buildList(api)
    case 'analysis':
      return buildAnalysis(api)
    case 'compact':
      return buildCompact(api)
    default:
      return buildList(api)
  }
}

// -- List: Header strip on top, filters below, campaign list as hero
function buildList(api: DockviewApi) {
  const header = api.addPanel({
    id: 'campaign-header',
    component: 'campaign-header',
    title: 'Campaign Header',
  })
  const filters = api.addPanel({
    id: 'campaign-filters',
    component: 'campaign-filters',
    title: 'Filters',
    position: { referencePanel: header, direction: 'below' },
  })
  api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: filters, direction: 'below' },
  })
}

// -- Analysis: Filters left sidebar (35%), header + list stacked right (65%)
function buildAnalysis(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'campaign-filters',
    component: 'campaign-filters',
    title: 'Filters',
  })
  const header = api.addPanel({
    id: 'campaign-header',
    component: 'campaign-header',
    title: 'Campaign Header',
    position: { referencePanel: filters, direction: 'right' },
  })
  api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaign List',
    position: { referencePanel: header, direction: 'below' },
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
