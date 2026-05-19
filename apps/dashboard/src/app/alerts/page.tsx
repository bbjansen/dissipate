'use client'

import { useCallback, useEffect, useState } from 'react'
import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  ALERTS_PANELS,
  ALERTS_PRESETS,
  buildAlertsPreset,
} from '@/features/alerts/alerts.workspace'
import {
  AlertFilterProvider,
  useAlertFilters,
} from '@/features/alerts/AlertFilterContext'
import { AlertStats } from '@/features/alerts/AlertStats'
import { AlertSeverityTimeline } from '@/features/alerts/AlertSeverityTimeline'
import { AlertFilters } from '@/features/alerts/AlertFilters'
import { AlertFeed } from '@/features/alerts/AlertFeed'
import { exportToCsv } from '@/shared/utils/export'

// ---------------------------------------------------------------------------
// Panel wrapper components — consume filter context
// ---------------------------------------------------------------------------

const LIMIT = 20

function AlertFeedPanel() {
  const {
    displayedAlerts, isLoading, canManageAlerts,
    acknowledge, dismiss, clearFilters,
  } = useAlertFilters()

  return (
    <PanelShell>
      <AlertFeed
        alerts={displayedAlerts}
        isLoading={isLoading}
        onAcknowledge={canManageAlerts ? (id) => acknowledge.mutate(id) : undefined}
        onDismiss={canManageAlerts ? (id) => dismiss.mutate(id) : undefined}
        onClearFilters={clearFilters}
      />
    </PanelShell>
  )
}

function AlertStatsPanel() {
  return (
    <PanelShell>
      <AlertStats />
    </PanelShell>
  )
}

function AlertTimelinePanel() {
  return (
    <PanelShell>
      <AlertSeverityTimeline />
    </PanelShell>
  )
}

function AlertFiltersPanel() {
  const { filters, setFilters, total } = useAlertFilters()

  return (
    <PanelShell>
      <AlertFilters
        filters={filters}
        onChange={setFilters}
        total={total}
        limit={LIMIT}
      />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Header right controls — export button + update indicator
// ---------------------------------------------------------------------------

function useElapsedSeconds(since: number | undefined): number {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (!since) return
    setElapsed(Math.floor((Date.now() - since) / 1000))
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - since) / 1000))
    }, 1000)
    return () => clearInterval(interval)
  }, [since])

  return elapsed
}

function formatElapsed(seconds: number): string {
  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ago`
}

function AlertHeaderControls() {
  const { displayedAlerts, dataUpdatedAt } = useAlertFilters()
  const elapsed = useElapsedSeconds(dataUpdatedAt || undefined)

  const handleExport = useCallback(() => {
    const headers = ['Title', 'Severity', 'Type', 'Body', 'Account ID', 'Campaign ID', 'Created At', 'Acknowledged At']
    const rows = displayedAlerts.map(a => [
      a.title,
      a.severity,
      a.type,
      a.body,
      a.account_id ?? '',
      a.campaign_id ?? '',
      a.created_at,
      a.acknowledged_at ?? '',
    ])
    exportToCsv('alerts.csv', headers, rows)
  }, [displayedAlerts])

  return (
    <div className="flex items-center gap-1.5">
      {dataUpdatedAt > 0 && (
        <div className="flex items-center gap-1.5 rounded border border-gray-800 bg-gray-900/60 px-2 py-0.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
          </span>
          <span className="text-[9px] text-gray-500 tabular-nums font-mono">
            {formatElapsed(elapsed)}
          </span>
        </div>
      )}
      {displayedAlerts.length > 0 && (
        <button
          onClick={handleExport}
          className="flex items-center gap-1 rounded border border-gray-700 bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
        >
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          Export
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'alert-feed': () => <AlertFeedPanel />,
  'alert-stats': () => <AlertStatsPanel />,
  'alert-timeline': () => <AlertTimelinePanel />,
  'alert-filters': () => <AlertFiltersPanel />,
}

// ---------------------------------------------------------------------------
// Inner page
// ---------------------------------------------------------------------------

function AlertsPageInner() {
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

  const alertsConfig: WorkspaceConfig = {
    pageId: 'alerts',
    title: 'Alerts Center',
    subtitle: 'Monitor and respond to CIB detections',
    components: panelComponents,
    panels: ALERTS_PANELS,
    presets: ALERTS_PRESETS,
    buildPreset: buildAlertsPreset,
    defaultPreset: 'monitor',
    headerRight: <AlertHeaderControls />,
  }

  return <Workspace config={alertsConfig} />
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function AlertsPage() {
  return (
    <AlertFilterProvider>
      <AlertsPageInner />
    </AlertFilterProvider>
  )
}
