'use client'

import dynamic from 'next/dynamic'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback'
import { entityPanelComponents } from './panels'
import {
  ENTITIES_PANELS,
  ENTITIES_PRESETS,
  buildEntitiesPreset,
  guestPanels,
} from './entities.workspace'

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
)

const config: WorkspaceConfig = {
  pageId: 'entities',
  title: 'Entity Explorer',
  subtitle: 'Narratives, hashtags, URLs and other entities across platforms',
  components: entityPanelComponents as any,
  panels: ENTITIES_PANELS,
  presets: ENTITIES_PRESETS,
  buildPreset: buildEntitiesPreset,
  defaultPreset: 'explorer',
}

export function EntitiesPageInner() {
  return <DockviewWorkspace config={config} guestPanels={guestPanels} />
}
