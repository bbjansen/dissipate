import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

export const WORKSPACE_PANELS: PanelDefinition[] = [
  {
    id: 'saved-views',
    title: 'Saved Views',
    description: 'Filter configurations saved from investigation pages',
    category: 'Investigation',
    icon: 'M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z',
  },
  {
    id: 'bookmarked-campaigns',
    title: 'Bookmarked Campaigns',
    description: 'Campaigns flagged for follow-up investigation',
    category: 'Investigation',
    icon: 'M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z',
  },
  {
    id: 'keyboard-shortcuts',
    title: 'Keyboard Shortcuts',
    description: 'Quick reference for navigation and actions',
    category: 'Reference',
    icon: 'M6.75 7.5l3 2.25-3 2.25m4.5 0h3m-9 8.25h13.5A2.25 2.25 0 0021 18V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v12a2.25 2.25 0 002.25 2.25z',
  },
  {
    id: 'layout-profiles',
    title: 'Layout Profiles',
    description: 'Manage saved panel layouts across all pages',
    category: 'Configuration',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
]

export const WORKSPACE_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'default',
    name: 'Default',
    description: 'Saved views and bookmarks side by side',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
  {
    key: 'reference',
    name: 'Reference',
    description: 'Shortcuts and profiles for setup',
    icon: 'M6.75 7.5l3 2.25-3 2.25m4.5 0h3m-9 8.25h13.5A2.25 2.25 0 0021 18V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v12a2.25 2.25 0 002.25 2.25z',
  },
]

export function buildWorkspacePreset(api: DockviewApi, key: string) {
  switch (key) {
    case 'reference':
      return buildReference(api)
    default:
      return buildDefault(api)
  }
}

function buildDefault(api: DockviewApi) {
  const views = api.addPanel({
    id: 'saved-views', component: 'saved-views', title: 'Saved Views',
  })
  api.addPanel({
    id: 'bookmarked-campaigns', component: 'bookmarked-campaigns', title: 'Bookmarked Campaigns',
    position: { referencePanel: views, direction: 'right' },
  })
  api.addPanel({
    id: 'keyboard-shortcuts', component: 'keyboard-shortcuts', title: 'Keyboard Shortcuts',
    position: { referencePanel: views, direction: 'below' },
  })
  api.addPanel({
    id: 'layout-profiles', component: 'layout-profiles', title: 'Layout Profiles',
    position: { referencePanel: views, direction: 'within' },
    inactive: true,
  })
}

function buildReference(api: DockviewApi) {
  const shortcuts = api.addPanel({
    id: 'keyboard-shortcuts', component: 'keyboard-shortcuts', title: 'Keyboard Shortcuts',
  })
  api.addPanel({
    id: 'layout-profiles', component: 'layout-profiles', title: 'Layout Profiles',
    position: { referencePanel: shortcuts, direction: 'right' },
  })
  api.addPanel({
    id: 'saved-views', component: 'saved-views', title: 'Saved Views',
    position: { referencePanel: shortcuts, direction: 'below' },
  })
}
