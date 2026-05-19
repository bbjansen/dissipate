'use client'

import { ActivityCharts } from '@/features/activity/ActivityCharts'
import { PipelineKanban } from '@/features/activity/PipelineKanban'
import { ThreatMap } from '@/features/activity/ThreatMap'
import { useActivityFeed } from '@/features/home/hooks/useStats'
import { PageHeader } from '@/shared/components/PageHeader'

function CategoryBar({ items }: { items: { narrative_category: string }[] }) {
  const counts: Record<string, number> = {}
  for (const item of items) {
    counts[item.narrative_category] = (counts[item.narrative_category] ?? 0) + 1
  }
  const total = items.length || 1
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1])

  const colors: Record<string, string> = {
    social_unrest: 'bg-red-500', election_integrity: 'bg-orange-500',
    health: 'bg-blue-500', economic: 'bg-yellow-500',
    military: 'bg-emerald-500', immigration: 'bg-violet-500', other: 'bg-gray-600',
  }

  return (
    <div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-gray-800">
        {sorted.map(([cat, count]) => (
          <div key={cat} className={`${colors[cat] ?? 'bg-gray-600'} transition-all`}
               style={{ width: `${(count / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {sorted.filter(([c]) => c !== 'other').map(([cat, count]) => (
          <span key={cat} className="flex items-center gap-1 text-[10px] text-gray-400">
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${colors[cat]}`} />
            {cat.replace(/_/g, ' ')} ({count})
          </span>
        ))}
      </div>
    </div>
  )
}

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900/80 px-3 py-2">
      <div className={`text-lg font-bold font-mono ${color ?? 'text-white'}`}>{value}</div>
      <div className="text-[10px] text-gray-500 uppercase tracking-wider">{label}</div>
      {sub && <div className="text-[10px] text-gray-600 mt-0.5">{sub}</div>}
    </div>
  )
}

export default function ActivityPage() {
  const { data } = useActivityFeed()
  const items = data ?? []
  const interesting = items.filter(i => i.narrative_category !== 'other')
  const withTactics = items.filter(i => (i.manipulation_tactics ?? []).some(t => t !== 'none'))
  const withThreats = items.filter(i => i.threat_level && i.threat_level !== 'none')
  const actors = new Set(items.map(i => i.threat_actor_type).filter(a => a && a !== 'none'))

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader
        title="Intelligence Feed"
        subtitle="Real-time CIB detection findings"
        stats={
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="text-[10px] font-mono font-bold text-emerald-400">LIVE</span>
            <div className="rounded border border-gray-800 bg-gray-900/60 px-2 py-0.5 text-center">
              <span className="font-mono text-xs font-bold text-white">{items.length}</span>
              <span className="ml-1 text-[9px] uppercase tracking-wider text-gray-500">findings</span>
            </div>
          </div>
        }
      />

      <div className="p-4 lg:p-6">

      {/* Stats row */}
      <div className="mb-4 grid grid-cols-2 md:grid-cols-5 gap-2">
        <StatCard label="Total findings" value={items.length} />
        <StatCard label="Flagged" value={interesting.length} color="text-red-400" sub={`${items.length ? Math.round((interesting.length / items.length) * 100) : 0}% of total`} />
        <StatCard label="With tactics" value={withTactics.length} color="text-amber-400" />
        <StatCard label="Threat signals" value={withThreats.length} color="text-orange-400" />
        <StatCard label="Actor types" value={actors.size} color="text-purple-400" />
      </div>

      {/* Geographic threat map */}
      {items.length > 0 && (
        <div className="mb-4">
          <ThreatMap items={items} />
        </div>
      )}

      {/* Category distribution bar */}
      {items.length > 0 && (
        <div className="mb-4 rounded-lg border border-gray-800 bg-gray-900/80 px-4 py-3">
          <CategoryBar items={items} />
        </div>
      )}

      {/* Analytics charts */}
      {items.length > 0 && (
        <div className="mb-4">
          <ActivityCharts items={items} />
        </div>
      )}

      {/* Pipeline kanban view */}
      <PipelineKanban />
      </div>
    </div>
  )
}
