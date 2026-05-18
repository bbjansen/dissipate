'use client'

import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import { KpiCardRow } from '@/features/home/KpiCardRow'
import { ThroughputSparkline } from '@/features/home/ThroughputSparkline'
import { ScoreDistributionChart } from '@/features/home/ScoreDistributionChart'
import { TopSuspiciousAccounts } from '@/features/home/TopSuspiciousAccounts'
import { RecentAlertsFeed } from '@/features/home/RecentAlertsFeed'
import { CollectorHealthSummary } from '@/features/home/CollectorHealthSummary'
import { CampaignActivityHeatmap } from '@/features/home/CampaignActivityHeatmap'
import { QuickActionsPanel } from '@/features/home/QuickActionsPanel'
import { InsightsPanel } from '@/features/home/InsightsPanel'
import { CampaignRiskMatrix } from '@/features/home/CampaignRiskMatrix'

export default function HomePage() {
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

  return (
    <div className="min-h-screen bg-gray-950 p-4 lg:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="relative text-lg font-semibold tracking-wide text-gray-100 uppercase">
            <span className="relative z-10">Threat Operations Center</span>
            <span className="absolute -inset-x-3 -inset-y-1.5 -z-0 rounded-lg bg-gradient-to-r from-cyan-500/10 via-transparent to-cyan-500/10 opacity-60 blur-sm animate-pulse" />
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 font-mono">
            CIB Detection Platform &mdash; Real-time Overview
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <span className="text-xs text-emerald-400 font-mono">LIVE</span>
        </div>
      </div>

      <KpiCardRow />

      <div className="mt-4">
        <InsightsPanel />
      </div>

      <div className="mt-4">
        <CampaignRiskMatrix />
      </div>

      <div className="mt-4">
        <QuickActionsPanel />
      </div>

      <div className="mt-4">
        <CollectorHealthSummary />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ThroughputSparkline />
        <ScoreDistributionChart />
      </div>

      <div className="mt-4">
        <CampaignActivityHeatmap />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TopSuspiciousAccounts />
        <RecentAlertsFeed />
      </div>
    </div>
  )
}
