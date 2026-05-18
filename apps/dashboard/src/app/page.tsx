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
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-bold text-white">Overview</h1>

      <KpiCardRow />
      <CollectorHealthSummary />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ThroughputSparkline />
        <ScoreDistributionChart />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TopSuspiciousAccounts />
        <RecentAlertsFeed />
      </div>
    </div>
  )
}
