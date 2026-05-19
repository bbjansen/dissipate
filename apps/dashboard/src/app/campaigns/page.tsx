'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { IDockviewPanelProps, WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import {
  CAMPAIGNS_PANELS,
  CAMPAIGNS_PRESETS,
  buildCampaignsPreset,
} from '@/features/campaigns/campaigns.workspace'
import { useCampaignList } from '@/features/campaigns/CampaignListView.hook'
import { CampaignListFilters } from '@/features/campaigns/CampaignListFilters'
import { CampaignListRow } from '@/features/campaigns/CampaignListRow'
import { CampaignBubbleView } from '@/features/campaigns/CampaignBubbleView'
import { CampaignTacticMatrix } from '@/features/campaigns/CampaignTacticMatrix'
import { CampaignCoordinationRadar } from '@/features/campaigns/CampaignCoordinationRadar'
import { useBookmarks } from '@/shared/hooks/useBookmarks.hook'
import { useToast } from '@/shared/components/ToastProvider'
import { exportToCsv } from '@/shared/utils/export'

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function CampaignStatsBadges() {
  const { campaigns } = useCampaignList()

  if (campaigns.length === 0) return null

  return (
    <>
      <div className="rounded bg-gray-900/60 px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-gray-200">{campaigns.length}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-gray-500">
          campaign{campaigns.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          High
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Med
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-green-500" />
          Low
        </span>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Header action buttons
// ---------------------------------------------------------------------------

function CampaignActionButtons() {
  const { campaigns } = useCampaignList()
  const { toast } = useToast()

  const handleExport = useCallback(() => {
    const headers = ['Name', 'Slug', 'Status', 'Coordination Score', 'Platforms', 'Accounts', 'Observations', 'First Activity', 'Last Activity']
    const rows = campaigns.map(c => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ])
    exportToCsv('campaigns.csv', headers, rows)
    toast('CSV exported', 'success')
  }, [campaigns, toast])

  if (campaigns.length === 0) return null

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1.5 rounded border border-gray-700 bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-gray-200"
    >
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
      </svg>
      Export
    </button>
  )
}

// ---------------------------------------------------------------------------
// Campaign Filters panel
// ---------------------------------------------------------------------------

function CampaignFiltersPanel() {
  const { campaigns } = useCampaignList()
  const { bookmarks } = useBookmarks()
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false)

  return (
    <PanelShell>
      <div className="space-y-3">
        <CampaignListFilters />
        {campaigns.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowBookmarkedOnly(prev => !prev)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                showBookmarkedOnly
                  ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                  : 'border-gray-700 bg-gray-800/60 text-gray-400 hover:border-gray-600 hover:text-gray-200'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill={showBookmarkedOnly ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={showBookmarkedOnly ? 0 : 1.5}>
                {showBookmarkedOnly ? (
                  <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                )}
              </svg>
              Bookmarked{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
            </button>
          </div>
        )}
      </div>
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Campaign List panel
// ---------------------------------------------------------------------------

function CampaignListPanel() {
  const { campaigns, isLoading, isError } = useCampaignList()
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false)
  const { bookmarks, toggleBookmark, isBookmarked } = useBookmarks()
  const { toast } = useToast()

  const visibleCampaigns = useMemo(() => {
    if (!showBookmarkedOnly) return campaigns
    return campaigns.filter(c => isBookmarked(c.campaign_id))
  }, [campaigns, showBookmarkedOnly, bookmarks])

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev => {
      if (prev.size === visibleCampaigns.length && visibleCampaigns.length > 0) {
        return new Set()
      }
      return new Set(visibleCampaigns.map(c => c.campaign_id))
    })
  }, [visibleCampaigns])

  const handleArchiveSelected = useCallback(() => {
    const ids = Array.from(selectedIds)
    console.log('Archive campaigns:', ids)
    setSelectedIds(new Set())
  }, [selectedIds])

  const handleExportSelected = useCallback(() => {
    const selected = campaigns.filter(c => selectedIds.has(c.campaign_id))
    const headers = ['Name', 'Slug', 'Status', 'Coordination Score', 'Platforms', 'Accounts', 'Observations', 'First Activity', 'Last Activity']
    const rows = selected.map(c => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ])
    exportToCsv('campaigns-selected.csv', headers, rows)
    toast('CSV exported', 'success')
    setSelectedIds(new Set())
  }, [selectedIds, campaigns, toast])

  if (isLoading) {
    return (
      <PanelShell>
        <div data-testid="campaigns-loading" className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex animate-pulse items-center gap-4 rounded-lg border-l-4 border-l-gray-700 bg-gray-900/50 px-4 py-4"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 rounded bg-gray-800" />
                <div className="h-3 w-72 rounded bg-gray-800/60" />
              </div>
              <div className="h-6 w-16 rounded bg-gray-800" />
            </div>
          ))}
        </div>
      </PanelShell>
    )
  }

  if (isError) {
    return (
      <PanelShell>
        <div className="flex flex-col items-center justify-center p-12 text-center">
          <div className="mb-4 rounded-full bg-red-500/10 p-4">
            <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>
          <p className="text-sm font-medium text-gray-200">Unable to load campaigns</p>
          <p className="mt-1 text-xs text-gray-400">
            There was a problem fetching campaign data. Please check your connection and try again.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 rounded-md border border-gray-700 px-4 py-2 text-xs text-gray-300 transition-colors hover:border-gray-600 hover:text-gray-200"
          >
            Retry
          </button>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      {visibleCampaigns.length === 0 ? (
        showBookmarkedOnly ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-800 px-8 py-12 text-center">
            <svg className="mb-3 h-8 w-8 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
            </svg>
            <p className="text-xs font-medium text-gray-400">No bookmarked campaigns</p>
            <p className="mt-1 text-xs text-gray-600">Click the star icon on a campaign to bookmark it.</p>
          </div>
        ) : (
          <EmptyState />
        )
      ) : (
        <div className="space-y-2">
          {/* Select all header */}
          <div className="flex items-center gap-3 px-4 py-2 text-xs text-gray-500">
            <input
              type="checkbox"
              aria-label="Select all campaigns"
              checked={selectedIds.size === visibleCampaigns.length && visibleCampaigns.length > 0}
              ref={el => {
                if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < visibleCampaigns.length
              }}
              onChange={toggleSelectAll}
              className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-600 bg-gray-800 text-cyan-500 accent-cyan-500 focus:ring-cyan-500/50 focus:ring-offset-0"
            />
            <span className="font-medium">
              {selectedIds.size > 0
                ? `${selectedIds.size} of ${visibleCampaigns.length} selected`
                : `${visibleCampaigns.length} campaign${visibleCampaigns.length !== 1 ? 's' : ''}`
              }
            </span>
          </div>

          {visibleCampaigns.map(c => (
            <CampaignListRow
              key={c.campaign_id}
              campaign={c}
              selected={selectedIds.has(c.campaign_id)}
              onToggleSelect={toggleSelect}
              bulkMode={selectedIds.size > 0}
              bookmarked={isBookmarked(c.campaign_id)}
              onToggleBookmark={(cid: string) => { const was = isBookmarked(cid); toggleBookmark(cid); toast(was ? 'Bookmark removed' : 'Campaign bookmarked', 'success') }}
            />
          ))}
        </div>
      )}

      {/* Floating action bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-gray-700 bg-gray-800 px-5 py-3 shadow-2xl shadow-black/40">
          <span className="flex items-center gap-2 text-xs font-medium text-gray-200">
            <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-cyan-500/20 px-2 text-xs font-bold tabular-nums text-cyan-400">
              {selectedIds.size}
            </span>
            selected
          </span>
          <span className="h-5 w-px bg-gray-700" />
          <button
            onClick={handleArchiveSelected}
            className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-gray-200"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0l-3-3m3 3l3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
            </svg>
            Archive selected
          </button>
          <button
            onClick={handleExportSelected}
            className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-gray-200"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            Export selected
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="rounded-md p-1.5 text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-200"
            aria-label="Clear selection"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
    </PanelShell>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-800 px-8 py-16 text-center">
      <div className="mb-4 rounded-full bg-gray-800/50 p-5">
        <svg
          className="h-10 w-10 text-gray-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
          />
        </svg>
      </div>
      <p className="text-sm font-medium text-gray-300">No campaigns detected</p>
      <p className="mt-2 max-w-sm text-xs text-gray-500">
        The detection engine is actively monitoring for coordinated inauthentic behavior
        across connected platforms. Campaigns will appear here when suspicious coordination
        patterns are identified.
      </p>
      <div className="mt-6 flex items-center gap-2 text-xs text-gray-600">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-500" />
        </span>
        Detection engine active
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Campaign Bubbles panel
// ---------------------------------------------------------------------------

function CampaignBubblesPanel() {
  const { campaigns, isLoading, isError } = useCampaignList()

  if (isLoading) {
    return (
      <PanelShell>
        <div className="flex h-[500px] items-center justify-center">
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Loading constellation...
          </div>
        </div>
      </PanelShell>
    )
  }

  if (isError) {
    return (
      <PanelShell>
        <div className="flex flex-col items-center justify-center p-12 text-center">
          <p className="text-sm font-medium text-gray-200">Unable to load campaigns</p>
          <p className="mt-1 text-xs text-gray-400">
            There was a problem fetching campaign data.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 rounded-md border border-gray-700 px-4 py-2 text-xs text-gray-300 transition-colors hover:border-gray-600 hover:text-gray-200"
          >
            Retry
          </button>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <CampaignBubbleView campaigns={campaigns} />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Campaign Tactic Matrix panel
// ---------------------------------------------------------------------------

function CampaignTacticMatrixPanel() {
  return (
    <PanelShell>
      <CampaignTacticMatrix />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Campaign Coordination Radar panel
// ---------------------------------------------------------------------------

function CampaignCoordinationRadarPanel() {
  return (
    <PanelShell>
      <CampaignCoordinationRadar />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'campaign-filters': () => <CampaignFiltersPanel />,
  'campaign-list': () => <CampaignListPanel />,
  'campaign-bubbles': () => <CampaignBubblesPanel />,
  'campaign-tactic-matrix': () => <CampaignTacticMatrixPanel />,
  'campaign-coordination-radar': () => <CampaignCoordinationRadarPanel />,
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function CampaignListPage() {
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
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  const campaignsConfig: WorkspaceConfig = {
    pageId: 'campaigns',
    title: 'Campaign Intelligence',
    subtitle: 'Active CIB operations and coordination patterns',
    components: panelComponents,
    panels: CAMPAIGNS_PANELS,
    presets: CAMPAIGNS_PRESETS,
    buildPreset: buildCampaignsPreset,
    defaultPreset: 'constellation',
    stats: <CampaignStatsBadges />,
    actions: <CampaignActionButtons />,
  }

  return <Workspace config={campaignsConfig} />
}
