'use client'

import { useCallback, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Layout } from 'react-grid-layout'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import { WidgetGrid, resetWidgetLayout, saveWidgetLayout } from '@/shared/components/WidgetGrid'
import { WidgetCard } from '@/shared/components/WidgetCard'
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

const LAYOUT_ID = 'home-overview'

const DEFAULT_LAYOUT: Layout[] = [
  { i: 'kpi-cards',          x: 0, y: 0,  w: 12, h: 2, minW: 6,  minH: 2 },
  { i: 'insights',           x: 0, y: 2,  w: 6,  h: 3, minW: 4,  minH: 2 },
  { i: 'risk-matrix',        x: 6, y: 2,  w: 6,  h: 3, minW: 4,  minH: 2 },
  { i: 'quick-actions',      x: 0, y: 5,  w: 12, h: 2, minW: 6,  minH: 2 },
  { i: 'collector-health',   x: 0, y: 7,  w: 6,  h: 3, minW: 4,  minH: 2 },
  { i: 'throughput',         x: 0, y: 10, w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'score-distribution', x: 6, y: 10, w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'campaign-heatmap',   x: 0, y: 14, w: 12, h: 3, minW: 6,  minH: 2 },
  { i: 'top-suspicious',     x: 0, y: 17, w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'recent-alerts',      x: 6, y: 17, w: 6,  h: 4, minW: 4,  minH: 3 },
]

export default function HomePage() {
  const qc = useQueryClient()
  const [isEditing, setIsEditing] = useState(false)
  const [resetKey, setResetKey] = useState(0)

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

  const handleResetLayout = useCallback(() => {
    resetWidgetLayout(LAYOUT_ID)
    setResetKey(k => k + 1)
  }, [])

  const handleSaveLayout = useCallback(() => {
    saveWidgetLayout(LAYOUT_ID)
  }, [])

  const handleDoneEditing = useCallback(() => {
    saveWidgetLayout(LAYOUT_ID)
    setIsEditing(false)
  }, [])

  const defaultLayout = useMemo(() => DEFAULT_LAYOUT, [])

  return (
    <div className="min-h-screen bg-gray-950 p-4 lg:p-6">
      {/* Page header */}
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

        <div className="flex items-center gap-3">
          {/* Edit Layout toggle */}
          <button
            type="button"
            onClick={() => setIsEditing(prev => !prev)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              isEditing
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-400'
                : 'border-gray-700 bg-gray-800/60 text-gray-400 hover:text-gray-200 hover:border-gray-600'
            }`}
          >
            {isEditing ? 'Editing Layout' : 'Edit Layout'}
          </button>

          {/* Live indicator */}
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="text-xs text-emerald-400 font-mono">LIVE</span>
          </div>
        </div>
      </div>

      {/* Floating edit toolbar */}
      {isEditing && (
        <div className="mb-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleResetLayout}
            className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-red-500/40 hover:text-red-400"
          >
            Reset Layout
          </button>
          <button
            type="button"
            onClick={handleSaveLayout}
            className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-emerald-500/40 hover:text-emerald-400"
          >
            Save
          </button>
          <button
            type="button"
            onClick={handleDoneEditing}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
          >
            Done Editing
          </button>
        </div>
      )}

      {/* Widget grid */}
      <WidgetGrid
        key={resetKey}
        layoutId={LAYOUT_ID}
        defaultLayout={defaultLayout}
        isEditing={isEditing}
      >
        <div key="kpi-cards">
          <WidgetCard title="Key Performance Indicators" isEditing={isEditing}>
            <KpiCardRow />
          </WidgetCard>
        </div>
        <div key="insights">
          <WidgetCard title="Insights" isEditing={isEditing}>
            <InsightsPanel />
          </WidgetCard>
        </div>
        <div key="risk-matrix">
          <WidgetCard title="Campaign Risk Matrix" isEditing={isEditing}>
            <CampaignRiskMatrix />
          </WidgetCard>
        </div>
        <div key="quick-actions">
          <WidgetCard title="Quick Actions" isEditing={isEditing}>
            <QuickActionsPanel />
          </WidgetCard>
        </div>
        <div key="collector-health">
          <WidgetCard title="Collector Health" isEditing={isEditing}>
            <CollectorHealthSummary />
          </WidgetCard>
        </div>
        <div key="throughput">
          <WidgetCard title="Throughput" isEditing={isEditing}>
            <ThroughputSparkline />
          </WidgetCard>
        </div>
        <div key="score-distribution">
          <WidgetCard title="Score Distribution" isEditing={isEditing}>
            <ScoreDistributionChart />
          </WidgetCard>
        </div>
        <div key="campaign-heatmap">
          <WidgetCard title="Campaign Activity Heatmap" isEditing={isEditing}>
            <CampaignActivityHeatmap />
          </WidgetCard>
        </div>
        <div key="top-suspicious">
          <WidgetCard title="Top Suspicious Accounts" isEditing={isEditing}>
            <TopSuspiciousAccounts />
          </WidgetCard>
        </div>
        <div key="recent-alerts">
          <WidgetCard title="Recent Alerts" isEditing={isEditing}>
            <RecentAlertsFeed />
          </WidgetCard>
        </div>
      </WidgetGrid>
    </div>
  )
}
