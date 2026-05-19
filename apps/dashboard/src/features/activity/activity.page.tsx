'use client'

import dynamic from 'next/dynamic'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback'
import { activityPanelComponents } from './panels'
import {
  ACTIVITY_PANELS,
  ACTIVITY_PRESETS,
  buildActivityPreset,
} from './activity.workspace'
import { useActivityFeed } from '@/features/home/hooks/useStats'

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
)

// ---------------------------------------------------------------------------
// Stats row
// ---------------------------------------------------------------------------

function StatCard({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="rounded bg-surface-card px-2 py-0.5 text-center">
      <span className={`font-mono tabular-nums text-xs font-bold ${color ?? 'text-content'}`}>{value}</span>
      <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">{label}</span>
    </div>
  )
}

function ActivityStats() {
  const { data } = useActivityFeed()
  const items = data ?? []
  const interesting = items.filter(i => i.narrative_category !== 'other')
  const withTactics = items.filter(i => (i.manipulation_tactics ?? []).some(t => t !== 'none'))
  const withThreats = items.filter(i => i.threat_level && i.threat_level !== 'none')
  const actors = new Set(items.map(i => i.threat_actor_type).filter(a => a && a !== 'none'))

  return (
    <>
      <StatCard label="findings" value={items.length} />
      <StatCard label="flagged" value={interesting.length} color="text-red-400" />
      <StatCard label="w/ tactics" value={withTactics.length} color="text-amber-400" />
      <StatCard label="threats" value={withThreats.length} color="text-orange-400" />
      <StatCard label="actors" value={actors.size} color="text-purple-400" />
    </>
  )
}

// ---------------------------------------------------------------------------
// LIVE indicator
// ---------------------------------------------------------------------------

function LiveIndicator() {
  return (
    <div className="flex items-center gap-1.5">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span className="text-[10px] font-mono font-bold text-emerald-400">LIVE</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page inner
// ---------------------------------------------------------------------------

const config: WorkspaceConfig = {
  pageId: 'activity',
  title: 'Live Feed',
  subtitle: 'Real-time enrichment findings',
  components: activityPanelComponents as any,
  panels: ACTIVITY_PANELS,
  presets: ACTIVITY_PRESETS,
  buildPreset: buildActivityPreset,
  defaultPreset: 'monitor',
}

export function ActivityPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<ActivityStats />}
      actions={<LiveIndicator />}
    />
  )
}
