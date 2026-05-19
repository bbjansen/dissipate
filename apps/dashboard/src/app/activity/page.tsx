'use client'

import { useEffect, useState } from 'react'
import { AuthGate } from '@/shared/components/AuthGate'
import type { IDockviewPanelProps, WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import {
  ACTIVITY_PANELS,
  ACTIVITY_PRESETS,
  buildActivityPreset,
} from '@/features/activity/activity.workspace'
import { useActivityFeed } from '@/features/home/hooks/useStats'
import { ActivityFeed } from '@/features/activity/ActivityFeed'
import { NarrativeTimelinePanel as NarrativeTimelineChart, ThreatGaugePanel as ThreatGaugeChart, TacticHeatmapPanel as TacticHeatmapChart, EntityGraphPanel as EntityGraphChart } from '@/features/activity/ActivityCharts'
import { ThreatMap } from '@/features/activity/ThreatMap'
import { PipelineKanban } from '@/features/activity/PipelineKanban'
import { NarrativeCategoryChart } from '@/features/activity/NarrativeCategoryChart'
import { ThreatLevelGauge } from '@/features/activity/ThreatLevelGauge'
import { TacticFrequencyChart } from '@/features/activity/TacticFrequencyChart'
import { EmotionalValenceChart } from '@/features/activity/EmotionalValenceChart'

// ---------------------------------------------------------------------------
// Panel wrapper components — pass data where needed
// ---------------------------------------------------------------------------

function ActivityFeedPanel() {
  return (
    <PanelShell>
      <ActivityFeed />
    </PanelShell>
  )
}

function NarrativeTimelinePanel() {
  const { data } = useActivityFeed()
  const items = data ?? []
  if (items.length === 0) return <PanelShell><div className="flex items-center justify-center py-8"><p className="text-xs text-content-muted">Waiting for data...</p></div></PanelShell>
  return <PanelShell><NarrativeTimelineChart items={items} /></PanelShell>
}

function ThreatGaugePanel() {
  const { data } = useActivityFeed()
  const items = data ?? []
  if (items.length === 0) return <PanelShell><div className="flex items-center justify-center py-8"><p className="text-xs text-content-muted">Waiting for data...</p></div></PanelShell>
  return <PanelShell><ThreatGaugeChart items={items} /></PanelShell>
}

function TacticHeatmapPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []
  if (items.length === 0) return <PanelShell><div className="flex items-center justify-center py-8"><p className="text-xs text-content-muted">Waiting for data...</p></div></PanelShell>
  return <PanelShell><TacticHeatmapChart items={items} /></PanelShell>
}

function EntityGraphPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []
  if (items.length === 0) return <PanelShell><div className="flex items-center justify-center py-8"><p className="text-xs text-content-muted">Waiting for data...</p></div></PanelShell>
  return <PanelShell><EntityGraphChart items={items} /></PanelShell>
}

function ThreatMapPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []

  if (items.length === 0) {
    return (
      <PanelShell>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-content-muted">Waiting for data...</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <ThreatMap items={items} />
    </PanelShell>
  )
}

function PipelineKanbanPanel() {
  return (
    <PanelShell>
      <PipelineKanban />
    </PanelShell>
  )
}

function NarrativeCategoryPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []

  if (items.length === 0) {
    return (
      <PanelShell>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-content-muted">Waiting for data...</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <NarrativeCategoryChart items={items} />
    </PanelShell>
  )
}

function ThreatLevelPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []

  if (items.length === 0) {
    return (
      <PanelShell>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-content-muted">Waiting for data...</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <ThreatLevelGauge items={items} />
    </PanelShell>
  )
}

function TacticFrequencyPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []

  if (items.length === 0) {
    return (
      <PanelShell>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-content-muted">Waiting for data...</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <TacticFrequencyChart items={items} />
    </PanelShell>
  )
}

function EmotionalValencePanel() {
  const { data } = useActivityFeed()
  const items = data ?? []

  if (items.length === 0) {
    return (
      <PanelShell>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-content-muted">Waiting for data...</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <EmotionalValenceChart items={items} />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'activity-feed': () => <ActivityFeedPanel />,
  'narrative-timeline': () => <NarrativeTimelinePanel />,
  'threat-gauge': () => <ThreatGaugePanel />,
  'tactic-heatmap': () => <TacticHeatmapPanel />,
  'entity-cooccurrence': () => <EntityGraphPanel />,
  'threat-map': () => <ThreatMapPanel />,
  'pipeline-kanban': () => <PipelineKanbanPanel />,
  'narrative-categories': () => <NarrativeCategoryPanel />,
  'threat-levels': () => <ThreatLevelPanel />,
  'tactic-frequency': () => <TacticFrequencyPanel />,
  'emotional-valence': () => <EmotionalValencePanel />,
}

// ---------------------------------------------------------------------------
// Stats row — rendered in the workspace header stats slot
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
// LIVE indicator — rendered in the workspace header actions slot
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
// Page
// ---------------------------------------------------------------------------

export default function ActivityPage() {
  const [Workspace, setWorkspace] = useState<typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  if (!Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  const activityConfig: WorkspaceConfig = {
    pageId: 'activity',
    title: 'Live Feed',
    subtitle: 'Real-time enrichment findings',
    components: panelComponents,
    panels: ACTIVITY_PANELS,
    presets: ACTIVITY_PRESETS,
    buildPreset: buildActivityPreset,
    defaultPreset: 'monitor',
    stats: <ActivityStats />,
    actions: <LiveIndicator />,
  }

  return (
    <AuthGate feature="Live Feed" preview="Real-time stream of enrichment findings from the detection pipeline">
      <Workspace config={activityConfig} />
    </AuthGate>
  )
}
