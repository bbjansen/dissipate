'use client'

import { useCallback, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import type { IDockviewPanelProps } from 'dockview-react'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  HOME_PANELS,
  HOME_PRESETS,
  buildHomePreset,
} from '@/features/home/home.workspace'

// Lazy panel components — loaded with the page, rendered inside dockview
import { KpiCardRow } from '@/features/home/KpiCardRow'
import { ThroughputSparkline } from '@/features/home/ThroughputSparkline'
import { ScoreDistributionChart } from '@/features/home/ScoreDistributionChart'
import { TopSuspiciousAccounts } from '@/features/home/TopSuspiciousAccounts'
import { RecentAlertsFeed } from '@/features/home/RecentAlertsFeed'
import { CollectorHealthSummary } from '@/features/home/CollectorHealthSummary'
import { CampaignActivityHeatmap } from '@/features/home/CampaignActivityHeatmap'
// QuickActionsPanel removed — replaced by Cmd+K command palette
import { InsightsPanel } from '@/features/home/InsightsPanel'
import { CampaignRiskMatrix } from '@/features/home/CampaignRiskMatrix'

// ---------------------------------------------------------------------------
// Panel shell — fills dockview panel space
// ---------------------------------------------------------------------------

function PanelShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col overflow-auto p-2">
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'kpi-cards': () => <PanelShell><KpiCardRow /></PanelShell>,
  insights: () => <PanelShell><InsightsPanel /></PanelShell>,
  'risk-matrix': () => <PanelShell><CampaignRiskMatrix /></PanelShell>,
  // quick-actions removed — use Cmd+K command palette
  'collector-health': () => <PanelShell><CollectorHealthSummary /></PanelShell>,
  throughput: () => <PanelShell><ThroughputSparkline /></PanelShell>,
  'score-distribution': () => <PanelShell><ScoreDistributionChart /></PanelShell>,
  'campaign-heatmap': () => <PanelShell><CampaignActivityHeatmap /></PanelShell>,
  'top-suspicious': () => <PanelShell><TopSuspiciousAccounts /></PanelShell>,
  'recent-alerts': () => <PanelShell><RecentAlertsFeed /></PanelShell>,
}

// ---------------------------------------------------------------------------
// Workspace config
// ---------------------------------------------------------------------------

const homeConfig: WorkspaceConfig = {
  pageId: 'home',
  title: 'Threat Operations Center',
  subtitle: 'CIB Detection Platform \u2014 Real-time Overview',
  components: panelComponents,
  panels: HOME_PANELS,
  presets: HOME_PRESETS,
  buildPreset: buildHomePreset,
  defaultPreset: 'analyst',
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function HomePage() {
  const qc = useQueryClient()
  const [Workspace, setWorkspace] = useState<typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null>(null)

  // Lazy-load the workspace wrapper
  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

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

  if (!Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-950">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  return <Workspace config={homeConfig} />
}
