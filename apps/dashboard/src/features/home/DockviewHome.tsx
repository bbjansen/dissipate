'use client'

import { useCallback, useRef } from 'react'
import {
  DockviewReact,
  DockviewDefaultTab,
  type DockviewApi,
  type DockviewReadyEvent,
  type IDockviewPanelProps,
  type IDockviewPanelHeaderProps,
} from 'dockview-react'
import { KpiCardRow } from './KpiCardRow'
import { ThroughputSparkline } from './ThroughputSparkline'
import { ScoreDistributionChart } from './ScoreDistributionChart'
import { TopSuspiciousAccounts } from './TopSuspiciousAccounts'
import { RecentAlertsFeed } from './RecentAlertsFeed'
import { CollectorHealthSummary } from './CollectorHealthSummary'
import { CampaignActivityHeatmap } from './CampaignActivityHeatmap'
import { QuickActionsPanel } from './QuickActionsPanel'
import { InsightsPanel } from './InsightsPanel'
import { CampaignRiskMatrix } from './CampaignRiskMatrix'

// ---------------------------------------------------------------------------
// Panel wrapper
// ---------------------------------------------------------------------------

function PanelShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col overflow-auto p-2">
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel registry
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'kpi-cards': () => <PanelShell><KpiCardRow /></PanelShell>,
  insights: () => <PanelShell><InsightsPanel /></PanelShell>,
  'risk-matrix': () => <PanelShell><CampaignRiskMatrix /></PanelShell>,
  'quick-actions': () => <PanelShell><QuickActionsPanel /></PanelShell>,
  'collector-health': () => <PanelShell><CollectorHealthSummary /></PanelShell>,
  throughput: () => <PanelShell><ThroughputSparkline /></PanelShell>,
  'score-distribution': () => <PanelShell><ScoreDistributionChart /></PanelShell>,
  'campaign-heatmap': () => <PanelShell><CampaignActivityHeatmap /></PanelShell>,
  'top-suspicious': () => <PanelShell><TopSuspiciousAccounts /></PanelShell>,
  'recent-alerts': () => <PanelShell><RecentAlertsFeed /></PanelShell>,
}

// ---------------------------------------------------------------------------
// Custom tab
// ---------------------------------------------------------------------------

function DissipateTab(props: IDockviewPanelHeaderProps) {
  return <DockviewDefaultTab {...props} hideClose={false} />
}

// ---------------------------------------------------------------------------
// Panel catalog (for Add Panel menu)
// ---------------------------------------------------------------------------

export interface PanelInfo {
  id: string
  title: string
}

export const PANEL_CATALOG: PanelInfo[] = [
  { id: 'kpi-cards', title: 'Key Performance Indicators' },
  { id: 'insights', title: 'Insights' },
  { id: 'risk-matrix', title: 'Campaign Risk Matrix' },
  { id: 'quick-actions', title: 'Quick Actions' },
  { id: 'collector-health', title: 'Collector Health' },
  { id: 'throughput', title: 'Throughput' },
  { id: 'score-distribution', title: 'Score Distribution' },
  { id: 'campaign-heatmap', title: 'Campaign Heatmap' },
  { id: 'top-suspicious', title: 'Top Suspicious Accounts' },
  { id: 'recent-alerts', title: 'Recent Alerts' },
]

// ---------------------------------------------------------------------------
// Layout presets — role-based
// ---------------------------------------------------------------------------

export type LayoutPreset = 'analyst' | 'ciso' | 'soc'

export const LAYOUT_PRESETS: { key: LayoutPreset; name: string; description: string }[] = [
  { key: 'analyst', name: 'Analyst', description: 'Data-dense, all panels visible' },
  { key: 'ciso', name: 'CISO Executive', description: 'High-level KPIs, risk, and trends' },
  { key: 'soc', name: 'SOC Operator', description: 'Alert-focused, real-time feeds' },
]

function buildAnalystLayout(api: DockviewApi) {
  // ┌──────────────────────────┬──────────────────────────┐
  // │ [Top Suspicious | KPI   │ [Campaign Heatmap |      │
  // │  | Insights | Actions]  │  Risk Matrix]            │
  // │                         ├──────────────────────────┤
  // │                         │ [Collector Health |      │
  // │                         │  Score Distribution]     │
  // ├──────────────────────────┼──────────────────────────┤
  // │ [Throughput]             │ [Recent Alerts]          │
  // └──────────────────────────┴──────────────────────────┘

  // Top-left group: primary data panels (tabbed)
  const topSuspicious = api.addPanel({
    id: 'top-suspicious', component: 'top-suspicious', title: 'Top Suspicious Accounts',
  })
  // Tab KPI behind it
  api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
    position: { referencePanel: topSuspicious, direction: 'within' },
    inactive: true,
  })
  // Tab Insights behind it
  api.addPanel({
    id: 'insights', component: 'insights', title: 'Insights',
    position: { referencePanel: topSuspicious, direction: 'within' },
    inactive: true,
  })
  // Tab Quick Actions behind it
  api.addPanel({
    id: 'quick-actions', component: 'quick-actions', title: 'Quick Actions',
    position: { referencePanel: topSuspicious, direction: 'within' },
    inactive: true,
  })

  // Top-right group: heatmap + risk matrix (tabbed)
  const heatmap = api.addPanel({
    id: 'campaign-heatmap', component: 'campaign-heatmap', title: 'Campaign Heatmap',
    position: { referencePanel: topSuspicious, direction: 'right' },
  })
  api.addPanel({
    id: 'risk-matrix', component: 'risk-matrix', title: 'Campaign Risk Matrix',
    position: { referencePanel: heatmap, direction: 'within' },
    inactive: true,
  })

  // Mid-right group: collector health + score distribution (tabbed, below heatmap)
  const health = api.addPanel({
    id: 'collector-health', component: 'collector-health', title: 'Collector Health',
    position: { referencePanel: heatmap, direction: 'below' },
  })
  api.addPanel({
    id: 'score-distribution', component: 'score-distribution', title: 'Score Distribution',
    position: { referencePanel: health, direction: 'within' },
    inactive: true,
  })

  // Bottom-left: throughput chart (full width of left column)
  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: topSuspicious, direction: 'below' },
  })

  // Bottom-right: recent alerts
  api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
    position: { referencePanel: throughput, direction: 'right' },
  })
}

function buildCisoLayout(api: DockviewApi) {
  // Executive: big KPIs and risk at top, trends at bottom
  const kpi = api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
  })
  const risk = api.addPanel({
    id: 'risk-matrix', component: 'risk-matrix', title: 'Campaign Risk Matrix',
    position: { referencePanel: kpi, direction: 'right' },
  })
  api.addPanel({
    id: 'insights', component: 'insights', title: 'Insights',
    position: { referencePanel: risk, direction: 'within' },
    inactive: true,
  })
  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: kpi, direction: 'below' },
  })
  api.addPanel({
    id: 'campaign-heatmap', component: 'campaign-heatmap', title: 'Campaign Heatmap',
    position: { referencePanel: throughput, direction: 'right' },
  })
}

function buildSocLayout(api: DockviewApi) {
  // SOC: alerts front and center, accounts + throughput supporting
  const alerts = api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
  })
  api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
    position: { referencePanel: alerts, direction: 'within' },
    inactive: true,
  })
  const topSuspicious = api.addPanel({
    id: 'top-suspicious', component: 'top-suspicious', title: 'Top Suspicious Accounts',
    position: { referencePanel: alerts, direction: 'right' },
  })
  api.addPanel({
    id: 'quick-actions', component: 'quick-actions', title: 'Quick Actions',
    position: { referencePanel: topSuspicious, direction: 'within' },
    inactive: true,
  })
  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: alerts, direction: 'below' },
  })
  api.addPanel({
    id: 'collector-health', component: 'collector-health', title: 'Collector Health',
    position: { referencePanel: throughput, direction: 'right' },
  })
}

const layoutBuilders: Record<LayoutPreset, (api: DockviewApi) => void> = {
  analyst: buildAnalystLayout,
  ciso: buildCisoLayout,
  soc: buildSocLayout,
}

// ---------------------------------------------------------------------------
// Layout persistence (localStorage fallback)
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'dissipate:dockview_layout:home'

function saveToStorage(api: DockviewApi) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(api.toJSON()))
  } catch { /* storage full */ }
}

function loadFromStorage(): object | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* corrupted */ }
  return null
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface DockviewHomeProps {
  /** Called when dockview API is ready */
  onApiReady?: (api: DockviewApi) => void
  /** Called whenever the layout changes — receives serialized layout data */
  onLayoutChange?: (layoutData: unknown) => void
  /** Serialized layout to restore (from profile system) */
  initialLayoutData?: unknown
}

export function DockviewHome({ onApiReady, onLayoutChange, initialLayoutData }: DockviewHomeProps) {
  const apiRef = useRef<DockviewApi | null>(null)
  const onLayoutChangeRef = useRef(onLayoutChange)
  onLayoutChangeRef.current = onLayoutChange

  const handleReady = useCallback(
    (event: DockviewReadyEvent) => {
      const api = event.api
      apiRef.current = api

      // Priority: profile data → localStorage → default analyst layout
      let restored = false

      if (initialLayoutData && typeof initialLayoutData === 'object') {
        try {
          api.fromJSON(initialLayoutData as any)
          restored = true
        } catch { /* corrupted profile data */ }
      }

      if (!restored) {
        const stored = loadFromStorage()
        if (stored) {
          try {
            api.fromJSON(stored as any)
            restored = true
          } catch {
            localStorage.removeItem(STORAGE_KEY)
          }
        }
      }

      if (!restored) {
        buildAnalystLayout(api)
      }

      onApiReady?.(api)

      // Auto-save on every layout change
      api.onDidLayoutChange(() => {
        saveToStorage(api)
        onLayoutChangeRef.current?.(api.toJSON())
      })
    },
    [onApiReady, initialLayoutData],
  )

  return (
    <DockviewReact
      className="dockview-theme-dissipate"
      onReady={handleReady}
      components={panelComponents}
      defaultTabComponent={DissipateTab}
    />
  )
}

// ---------------------------------------------------------------------------
// Imperative helpers
// ---------------------------------------------------------------------------

/** Add or focus a panel */
export function addOrFocusPanel(api: DockviewApi, info: PanelInfo) {
  const existing = api.getPanel(info.id)
  if (existing) {
    existing.api.setActive()
    return
  }
  api.addPanel({ id: info.id, component: info.id, title: info.title })
}

/** Apply a preset layout */
export function applyPreset(api: DockviewApi, preset: LayoutPreset) {
  api.clear()
  layoutBuilders[preset](api)
  saveToStorage(api)
}

/** Apply a serialized layout from a profile */
export function applySerializedLayout(api: DockviewApi, layoutData: unknown) {
  if (!layoutData || typeof layoutData !== 'object') return
  try {
    api.fromJSON(layoutData as any)
    saveToStorage(api)
  } catch {
    // Invalid layout — reset to default
    api.clear()
    buildAnalystLayout(api)
    saveToStorage(api)
  }
}

/** Get the current serialized layout */
export function getLayoutData(api: DockviewApi): unknown {
  return api.toJSON()
}

/** Reset to default analyst layout */
export function resetDockviewLayout(api: DockviewApi) {
  localStorage.removeItem(STORAGE_KEY)
  api.clear()
  buildAnalystLayout(api)
  saveToStorage(api)
}
