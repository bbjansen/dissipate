'use client'

import { KpiCardRow } from '@/features/home/KpiCardRow'
import { ThroughputSparkline } from '@/features/home/ThroughputSparkline'
import { ScoreDistributionChart } from '@/features/home/ScoreDistributionChart'
import { TopSuspiciousAccounts } from '@/features/home/TopSuspiciousAccounts'
import { RecentAlertsFeed } from '@/features/home/RecentAlertsFeed'

export default function HomePage() {
  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-bold text-white">Overview</h1>

      <KpiCardRow />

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
