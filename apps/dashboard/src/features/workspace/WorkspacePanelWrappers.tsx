'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import { useSavedViews } from '@/shared/hooks/useSavedViews.hook'
import { useBookmarks } from '@/shared/hooks/useBookmarks.hook'
import { useToast } from '@/shared/components/ToastProvider'

// ---------------------------------------------------------------------------
// Home panels (standalone)
// ---------------------------------------------------------------------------

import { KpiCardRow } from '@/features/home/KpiCardRow'
import { ThroughputSparkline } from '@/features/home/ThroughputSparkline'
import { ScoreDistributionChart } from '@/features/home/ScoreDistributionChart'
import { TopSuspiciousAccounts } from '@/features/home/TopSuspiciousAccounts'
import { RecentAlertsFeed } from '@/features/home/RecentAlertsFeed'
import { CollectorHealthSummary } from '@/features/home/CollectorHealthSummary'
import { CampaignActivityHeatmap } from '@/features/home/CampaignActivityHeatmap'
import { InsightsPanel } from '@/features/home/InsightsPanel'
import { CampaignRiskMatrix } from '@/features/home/CampaignRiskMatrix'

// ---------------------------------------------------------------------------
// Activity panels (standalone)
// ---------------------------------------------------------------------------

import { ActivityFeed } from '@/features/activity/ActivityFeed'
import { ActivityCharts } from '@/features/activity/ActivityCharts'
import { ThreatMap } from '@/features/activity/ThreatMap'
import { PipelineKanban } from '@/features/activity/PipelineKanban'
import { useActivityFeed } from '@/features/home/hooks/useStats'

// ---------------------------------------------------------------------------
// Alert panels (standalone)
// ---------------------------------------------------------------------------

import { AlertStats } from '@/features/alerts/AlertStats'
import { AlertSeverityTimeline } from '@/features/alerts/AlertSeverityTimeline'
import { AlertFeed } from '@/features/alerts/AlertFeed'
import { AlertResponseTracker } from '@/features/alerts/AlertResponseTracker'
import { AlertGeographicBreakdown } from '@/features/alerts/AlertGeographicBreakdown'

// ---------------------------------------------------------------------------
// Campaign panels (standalone)
// ---------------------------------------------------------------------------

import { useCampaignList } from '@/features/campaigns/CampaignListView.hook'
import { CampaignListRow } from '@/features/campaigns/CampaignListRow'
import { CampaignBubbleView } from '@/features/campaigns/CampaignBubbleView'
import { CampaignListFilters } from '@/features/campaigns/CampaignListFilters'

// ---------------------------------------------------------------------------
// Audit panels (standalone charts)
// ---------------------------------------------------------------------------

import { AuditActivityChart } from '@/features/audit/AuditActivityChart'
import { AuditActionBreakdown } from '@/features/audit/AuditActionBreakdown'
import { AuditActorActivity } from '@/features/audit/AuditActorActivity'

// ---------------------------------------------------------------------------
// Account panels (standalone)
// ---------------------------------------------------------------------------

import { AccountTable } from '@/features/accounts/AccountTable'
import { AccountScatterPlot } from '@/features/accounts/AccountScatterPlot'
import { ScoreHeatmap } from '@/features/accounts/ScoreHeatmap'

// ---------------------------------------------------------------------------
// Entity panels
// ---------------------------------------------------------------------------

import { EntityTable } from '@/features/entities/EntityTable'

// ---------------------------------------------------------------------------
// Network panels (standalone)
// ---------------------------------------------------------------------------

import { NetworkStats } from '@/features/network/NetworkStats'
import { NetworkLegend } from '@/features/network/NetworkLegend'
import { TopEdgesPanel } from '@/features/network/TopEdgesPanel'

// ---------------------------------------------------------------------------
// Data hooks
// ---------------------------------------------------------------------------

import { useAlerts } from '@/features/alerts/hooks/useAlerts'
import { useAccountList } from '@/features/accounts/hooks/useAccounts'
import { useEntityList, useEntityGraph } from '@/features/entities/hooks/useEntities'
import { useNetworkGraph } from '@/features/network/hooks/useNetworkGraph'
import { useAuditLog } from '@/features/audit/hooks/useAuditLog'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const PAGE_META: Record<string, { label: string; color: string; bg: string }> = {
  '/campaigns': { label: 'Campaigns', color: 'text-blue-400', bg: 'bg-blue-500/10' },
  '/accounts': { label: 'Accounts', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  '/network': { label: 'Network', color: 'text-purple-400', bg: 'bg-purple-500/10' },
  '/alerts': { label: 'Alerts', color: 'text-red-400', bg: 'bg-red-500/10' },
  '/entities': { label: 'Entities', color: 'text-amber-400', bg: 'bg-amber-500/10' },
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch { return iso }
}

function LoadingPlaceholder({ text = 'Loading...' }: { text?: string }) {
  return (
    <PanelShell>
      <div className="flex items-center justify-center py-8">
        <p className="text-xs text-content-muted">{text}</p>
      </div>
    </PanelShell>
  )
}

function ContextPlaceholder({ text }: { text: string }) {
  return (
    <PanelShell>
      <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
        <p className="text-xs">{text}</p>
      </div>
    </PanelShell>
  )
}

const SHORTCUTS = [
  { keys: '\u2318 K', description: 'Command palette' },
  { keys: '\u2318 B', description: 'Toggle panels drawer' },
  { keys: 'g h', description: 'Go to Home' },
  { keys: 'g c', description: 'Go to Campaigns' },
  { keys: 'g a', description: 'Go to Accounts' },
  { keys: 'g n', description: 'Go to Network' },
  { keys: 'g e', description: 'Go to Entities' },
  { keys: 'g l', description: 'Go to Alerts' },
  { keys: 'g w', description: 'Go to Workspace' },
  { keys: 'g r', description: 'Go to Reports' },
  { keys: '?', description: 'Show shortcuts help' },
  { keys: 'Esc', description: 'Close modal / panel' },
]

const NETWORK_DEFAULT_PARAMS = { hours: 24, min_weight: 1, limit: 500 }

// ---------------------------------------------------------------------------
// Workspace-native panels
// ---------------------------------------------------------------------------

function SavedViewsPanel() {
  const { views, loadView, deleteView } = useSavedViews()
  const { toast } = useToast()

  if (views.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
          <svg className="h-8 w-8 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z" />
          </svg>
          <p className="text-xs text-content-muted">No saved views yet</p>
          <p className="max-w-xs text-[10px] text-content-muted">Use the Save View button on any filter bar to save investigation configurations.</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <div className="space-y-2">
        {views.map(view => {
          const meta = PAGE_META[view.page] ?? { label: view.page, color: 'text-content-secondary', bg: 'bg-gray-800' }
          const filterCount = Object.keys(view.filters).length
          return (
            <div key={view.id} className="group flex items-center gap-3 rounded-lg bg-white/[0.02] px-3 py-2.5 transition-colors hover:bg-white/[0.04]">
              <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${meta.bg} ${meta.color}`}>
                {meta.label.slice(0, 3).toUpperCase()}
              </span>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-medium text-content truncate block">{view.name}</span>
                <span className="text-[10px] text-content-muted font-mono">
                  {filterCount} filter{filterCount !== 1 ? 's' : ''} &middot; {formatDate(view.createdAt)}
                </span>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => loadView(view.id)} className="rounded p-1 text-content-muted hover:bg-cyan-500/10 hover:text-cyan-400" title="Load view">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                  </svg>
                </button>
                <button onClick={() => { deleteView(view.id); toast('View deleted', 'info') }} className="rounded p-1 text-content-muted hover:bg-red-500/10 hover:text-red-400" title="Delete view">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </PanelShell>
  )
}

function BookmarkedCampaignsPanel() {
  const { bookmarks, toggleBookmark } = useBookmarks()
  const router = useRouter()

  if (bookmarks.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
          <svg className="h-8 w-8 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
          </svg>
          <p className="text-xs text-content-muted">No bookmarked campaigns</p>
          <p className="max-w-xs text-[10px] text-content-muted">Bookmark campaigns from the campaign list or detail pages.</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <div className="space-y-1.5">
        {bookmarks.map(id => (
          <div key={id} className="group flex items-center gap-3 rounded-lg bg-white/[0.02] px-3 py-2 transition-colors hover:bg-white/[0.04]">
            <span className="text-xs font-mono text-blue-400 truncate flex-1 cursor-pointer hover:underline" onClick={() => router.push(`/campaigns/${id}`)}>
              {id.length > 20 ? `${id.slice(0, 12)}...${id.slice(-8)}` : id}
            </span>
            <button onClick={() => toggleBookmark(id)} className="rounded p-1 text-content-muted opacity-0 group-hover:opacity-100 hover:bg-red-500/10 hover:text-red-400 transition-all" title="Remove bookmark">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </PanelShell>
  )
}

function KeyboardShortcutsPanel() {
  return (
    <PanelShell>
      <div className="space-y-1">
        {SHORTCUTS.map(s => (
          <div key={s.keys} className="flex items-center justify-between py-1.5 border-b border-border/30 last:border-0">
            <span className="text-xs text-content-secondary">{s.description}</span>
            <div className="flex items-center gap-1">
              {s.keys.split(' ').map((k, i) => (
                <kbd key={i} className="rounded border border-border bg-gray-800 px-1.5 py-0.5 text-[10px] font-mono text-content-secondary">{k}</kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </PanelShell>
  )
}

function LayoutProfilesPanel() {
  const pages = ['home', 'accounts', 'campaigns', 'network', 'entities', 'alerts']
  return (
    <PanelShell>
      <div className="space-y-2">
        <p className="text-[10px] text-content-muted">Saved layout profiles per page. Manage via the profile button in each page&apos;s header.</p>
        {pages.map(page => {
          const key = `dissipate:dockview_layout:${page}`
          const hasLayout = typeof window !== 'undefined' && localStorage.getItem(key) !== null
          return (
            <div key={page} className="flex items-center justify-between rounded-lg bg-white/[0.02] px-3 py-2">
              <span className="text-xs font-medium text-content capitalize">{page}</span>
              <span className={`text-[10px] font-mono ${hasLayout ? 'text-cyan-400' : 'text-content-muted'}`}>
                {hasLayout ? 'Custom layout' : 'Default'}
              </span>
            </div>
          )
        })}
      </div>
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Activity panels
// ---------------------------------------------------------------------------

function WsActivityChartsPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []
  if (items.length === 0) return <LoadingPlaceholder text="Waiting for data..." />
  return <PanelShell><ActivityCharts items={items} /></PanelShell>
}

function WsThreatMapPanel() {
  const { data } = useActivityFeed()
  const items = data ?? []
  if (items.length === 0) return <LoadingPlaceholder text="Waiting for data..." />
  return <PanelShell><ThreatMap items={items} /></PanelShell>
}

// ---------------------------------------------------------------------------
// Alert panel
// ---------------------------------------------------------------------------

function WsAlertFeedPanel() {
  const { data, isLoading } = useAlerts({ page: 1, limit: 20 })
  const alerts = data?.data ?? []
  return (
    <PanelShell>
      <AlertFeed alerts={alerts} isLoading={isLoading} onClearFilters={() => {}} />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Campaign panels
// ---------------------------------------------------------------------------

function WsCampaignListPanel() {
  const { campaigns, isLoading, isError } = useCampaignList()
  const { isBookmarked, toggleBookmark } = useBookmarks()
  const { toast } = useToast()
  const router = useRouter()

  if (isLoading) {
    return (
      <PanelShell>
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex animate-pulse items-center gap-4 rounded-lg border-l-4 border-l-gray-700 bg-surface-card px-4 py-4" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="flex-1 space-y-2"><div className="h-4 w-48 rounded bg-gray-800" /><div className="h-3 w-72 rounded bg-gray-800/60" /></div>
              <div className="h-6 w-16 rounded bg-gray-800" />
            </div>
          ))}
        </div>
      </PanelShell>
    )
  }

  if (isError || campaigns.length === 0) {
    return <ContextPlaceholder text={isError ? 'Unable to load campaigns' : 'No campaigns detected'} />
  }

  return (
    <PanelShell>
      <div className="space-y-2">
        {campaigns.map(c => (
          <CampaignListRow
            key={c.campaign_id}
            campaign={c}
            selected={false}
            onToggleSelect={() => router.push(`/campaigns/${c.campaign_id}`)}
            bulkMode={false}
            bookmarked={isBookmarked(c.campaign_id)}
            onToggleBookmark={(cid: string) => { const was = isBookmarked(cid); toggleBookmark(cid); toast(was ? 'Bookmark removed' : 'Campaign bookmarked', 'success') }}
          />
        ))}
      </div>
    </PanelShell>
  )
}

function WsCampaignBubblesPanel() {
  const { campaigns, isLoading } = useCampaignList()
  if (isLoading) return <LoadingPlaceholder text="Loading constellation..." />
  return <PanelShell><CampaignBubbleView campaigns={campaigns} /></PanelShell>
}

// ---------------------------------------------------------------------------
// Account panels
// ---------------------------------------------------------------------------

function WsAccountTablePanel() {
  const { data, isLoading } = useAccountList({ page: 1, limit: 25 })
  const accounts = data?.data ?? []
  const totalPages = data?.meta ? Math.ceil(data.meta.total / data.meta.limit) : 1
  if (isLoading) return <LoadingPlaceholder text="Loading accounts..." />
  if (accounts.length === 0) return <LoadingPlaceholder text="No accounts found" />
  return (
    <PanelShell>
      <AccountTable accounts={accounts} page={1} totalPages={totalPages} onPageChange={() => {}} sort="coordination_score" order="desc" onSortChange={() => {}} />
    </PanelShell>
  )
}

function WsAccountScatterPlotPanel() {
  const { data, isLoading } = useAccountList({ page: 1, limit: 100 })
  const accounts = data?.data ?? []
  if (isLoading) return <LoadingPlaceholder text="Loading scatter..." />
  return <PanelShell><AccountScatterPlot accounts={accounts} /></PanelShell>
}

function WsScoreHeatmapPanel() {
  const { data, isLoading } = useAccountList({ page: 1, limit: 100 })
  const accounts = data?.data ?? []
  if (isLoading) return <LoadingPlaceholder text="Loading heatmap..." />
  if (accounts.length === 0) return <LoadingPlaceholder text="No accounts found" />
  return <PanelShell><ScoreHeatmap accounts={accounts} /></PanelShell>
}

// ---------------------------------------------------------------------------
// Entity panels
// ---------------------------------------------------------------------------

function WsEntityTablePanel() {
  const { data, isLoading } = useEntityList({ page: 1, limit: 25 })
  const entities = data?.data ?? []
  const totalPages = data?.meta ? Math.ceil(data.meta.total / data.meta.limit) : 1
  if (isLoading) return <LoadingPlaceholder text="Loading entities..." />
  if (entities.length === 0) return <LoadingPlaceholder text="No entities found" />
  return (
    <PanelShell>
      <EntityTable entities={entities} page={1} totalPages={totalPages} onPageChange={() => {}} sort="mention_count" order="desc" onSortChange={() => {}} onResetSearch={() => {}} />
    </PanelShell>
  )
}

function WsEntityGraphPanel() {
  const [GraphComp, setGraphComp] = useState<typeof import('@/features/entities/EntityGraph').EntityGraphInner | null>(null)
  const { data: graphData, isLoading } = useEntityGraph({ limit: 100 })

  useEffect(() => {
    let cancelled = false
    import('@/features/entities/EntityGraph').then((mod) => { if (!cancelled) setGraphComp(() => mod.EntityGraphInner) })
    return () => { cancelled = true }
  }, [])

  if (isLoading || !GraphComp) return <LoadingPlaceholder text="Loading entity graph..." />
  if (!graphData) return <ContextPlaceholder text="No graph data available" />
  return <PanelShell className="!p-0"><GraphComp data={graphData} /></PanelShell>
}

// ---------------------------------------------------------------------------
// Network panels
// ---------------------------------------------------------------------------

function WsNetworkGraphPanel() {
  const [GraphComp, setGraphComp] = useState<typeof import('@/features/network/GlobalNetworkGraph').GlobalNetworkGraph | null>(null)
  const { data, isLoading } = useNetworkGraph(NETWORK_DEFAULT_PARAMS)

  useEffect(() => {
    let cancelled = false
    import('@/features/network/GlobalNetworkGraph').then((mod) => { if (!cancelled) setGraphComp(() => mod.GlobalNetworkGraph) })
    return () => { cancelled = true }
  }, [])

  if (isLoading || !GraphComp || !data) {
    return (
      <PanelShell>
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <svg className="h-8 w-8 animate-spin text-cyan-500/60" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-xs text-content-muted">Scanning network topology...</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <div className="relative h-full w-full">
      <GraphComp data={data} onNodeSelect={() => {}} />
    </div>
  )
}

function WsNetworkStatsPanel() {
  const { data, isLoading } = useNetworkGraph(NETWORK_DEFAULT_PARAMS)
  if (isLoading || !data) return <LoadingPlaceholder text="Loading stats..." />
  const nodeCount = data.nodes?.length ?? 0
  const edgeCount = data.edges?.length ?? 0
  const avgWeight = edgeCount > 0 ? data.edges.reduce((s: number, e: any) => s + (e.weight ?? 0), 0) / edgeCount : 0
  return (
    <PanelShell>
      <NetworkStats nodeCount={nodeCount} edgeCount={edgeCount} avgWeight={avgWeight} clusterCount={0} clusters={[]} onClusterSelect={() => {}} selectedCluster={null} />
    </PanelShell>
  )
}

function WsNetworkTopEdgesPanel() {
  const { data, isLoading } = useNetworkGraph(NETWORK_DEFAULT_PARAMS)
  if (isLoading || !data || !data.edges?.length) return <LoadingPlaceholder text="No edge data" />
  return <PanelShell><TopEdgesPanel data={data} onEdgeSelect={() => {}} /></PanelShell>
}

// ---------------------------------------------------------------------------
// Audit panels
// ---------------------------------------------------------------------------

function WsAuditLogPanel() {
  const { data, isLoading } = useAuditLog({ page: 1, limit: 25 })
  const entries = data?.items ?? []

  if (isLoading) return <LoadingPlaceholder text="Loading audit log..." />
  if (entries.length === 0) return <LoadingPlaceholder text="No audit entries found" />

  return (
    <PanelShell>
      <div className="overflow-auto rounded-lg border border-border/60">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border/60 bg-white/[0.02]">
              <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Timestamp</th>
              <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Actor</th>
              <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Action</th>
              <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Resource</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/40">
            {entries.map((entry: any) => (
              <tr key={entry.id} className="transition-colors hover:bg-white/[0.04]">
                <td className="px-4 py-2.5 text-content font-mono tabular-nums whitespace-nowrap text-xs">{new Date(entry.created_at).toLocaleString()}</td>
                <td className="px-4 py-2.5 text-xs text-content truncate max-w-[180px]">{entry.actor_email ?? entry.actor_id ?? 'System'}</td>
                <td className="px-4 py-2.5 text-xs text-content-secondary">{entry.action}</td>
                <td className="px-4 py-2.5 text-xs text-content-secondary capitalize">{entry.resource_type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Panel components map -- universal registry for DockviewWorkspace
// ---------------------------------------------------------------------------

export const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  // Workspace-native panels
  'saved-views': () => <SavedViewsPanel />,
  'bookmarked-campaigns': () => <BookmarkedCampaignsPanel />,
  'keyboard-shortcuts': () => <KeyboardShortcutsPanel />,
  'layout-profiles': () => <LayoutProfilesPanel />,

  // Home / Overview panels (standalone)
  'kpi-cards': () => <PanelShell><KpiCardRow /></PanelShell>,
  insights: () => <PanelShell><InsightsPanel /></PanelShell>,
  'risk-matrix': () => <PanelShell><CampaignRiskMatrix /></PanelShell>,
  'collector-health': () => <PanelShell><CollectorHealthSummary /></PanelShell>,
  throughput: () => <PanelShell><ThroughputSparkline /></PanelShell>,
  'score-distribution': () => <PanelShell><ScoreDistributionChart /></PanelShell>,
  'campaign-heatmap': () => <PanelShell><CampaignActivityHeatmap /></PanelShell>,
  'top-suspicious': () => <PanelShell><TopSuspiciousAccounts /></PanelShell>,
  'recent-alerts': () => <PanelShell><RecentAlertsFeed /></PanelShell>,

  // Activity / Intelligence panels
  'activity-feed': () => <PanelShell><ActivityFeed /></PanelShell>,
  'activity-charts': () => <WsActivityChartsPanel />,
  'threat-map': () => <WsThreatMapPanel />,
  'pipeline-kanban': () => <PanelShell><PipelineKanban /></PanelShell>,

  // Alert panels
  'alert-feed': () => <WsAlertFeedPanel />,
  'alert-stats': () => <PanelShell><AlertStats /></PanelShell>,
  'alert-timeline': () => <PanelShell><AlertSeverityTimeline /></PanelShell>,
  'alert-filters': () => <ContextPlaceholder text="Use the Alerts page for full filter controls" />,
  'alert-response': () => <PanelShell><AlertResponseTracker /></PanelShell>,
  'alert-geographic': () => <PanelShell><AlertGeographicBreakdown /></PanelShell>,

  // Campaign panels
  'campaign-filters': () => <PanelShell><CampaignListFilters /></PanelShell>,
  'campaign-list': () => <WsCampaignListPanel />,
  'campaign-bubbles': () => <WsCampaignBubblesPanel />,

  // Account panels
  'account-table': () => <WsAccountTablePanel />,
  'account-scatter-plot': () => <WsAccountScatterPlotPanel />,
  'score-heatmap': () => <WsScoreHeatmapPanel />,
  'account-filters': () => <ContextPlaceholder text="Use the Accounts page for full filter controls" />,

  // Entity panels
  'entity-graph': () => <WsEntityGraphPanel />,
  'entity-table': () => <WsEntityTablePanel />,

  // Network panels
  'network-graph': () => <WsNetworkGraphPanel />,
  'network-stats': () => <WsNetworkStatsPanel />,
  'network-neighborhood': () => <ContextPlaceholder text="Use the Network page for neighborhood inspection" />,
  'network-top-edges': () => <WsNetworkTopEdgesPanel />,
  'network-path-finder': () => <ContextPlaceholder text="Use the Network page for path finding" />,
  'network-time-slider': () => <ContextPlaceholder text="Use the Network page for time slider controls" />,
  'network-legend': () => <PanelShell><NetworkLegend /></PanelShell>,
  'network-selection': () => <ContextPlaceholder text="Use the Network page for multi-select" />,

  // Audit panels
  'audit-log': () => <WsAuditLogPanel />,
  'audit-timeline': () => <PanelShell><AuditActivityChart /></PanelShell>,
  'audit-actions': () => <PanelShell><AuditActionBreakdown /></PanelShell>,
  'audit-actors': () => <PanelShell><AuditActorActivity /></PanelShell>,
}
