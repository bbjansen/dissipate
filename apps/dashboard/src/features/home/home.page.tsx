'use client'

import dynamic from 'next/dynamic'
import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback'
import { homePanelComponents } from './panels'
import {
  HOME_PANELS,
  HOME_PRESETS,
  buildHomePreset,
  guestPanels,
} from './home.workspace'

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
)

const config: WorkspaceConfig = {
  pageId: 'home',
  title: 'Threat Operations Center',
  subtitle: 'Real-time overview',
  components: homePanelComponents as any,
  panels: HOME_PANELS,
  presets: HOME_PRESETS,
  buildPreset: buildHomePreset,
  defaultPreset: 'analyst',
}

export function HomePageInner() {
  const qc = useQueryClient()

  useSocketRoom('dashboard:overview')

  const handleNewAlert = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['alerts', 'recent'] })
    qc.invalidateQueries({ queryKey: ['stats', 'overview'] })
  }, [qc])

  const handleScoreUpdate = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['accounts', 'top-suspicious'] })
    qc.invalidateQueries({ queryKey: ['stats', 'score-distribution'] })
  }, [qc])

  useSocketEvent('new_alert', handleNewAlert)
  useSocketEvent('score_update', handleScoreUpdate)

  return <DockviewWorkspace config={config} guestPanels={guestPanels} />
}
