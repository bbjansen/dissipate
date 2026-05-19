'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { WorkspaceConfig, IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import {
  WORKSPACE_PANELS,
  WORKSPACE_PRESETS,
  buildWorkspacePreset,
} from '@/features/workspace/workspace.workspace'
import { useSavedViews } from '@/shared/hooks/useSavedViews.hook'
import { useBookmarks } from '@/shared/hooks/useBookmarks.hook'
import { useToast } from '@/shared/components/ToastProvider'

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

// ---------------------------------------------------------------------------
// Panel: Saved Views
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
          <p className="text-xs text-gray-500">No saved views yet</p>
          <p className="max-w-xs text-[10px] text-gray-600">Use the Save View button on any filter bar to save investigation configurations.</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <div className="space-y-2">
        {views.map(view => {
          const meta = PAGE_META[view.page] ?? { label: view.page, color: 'text-gray-400', bg: 'bg-gray-800' }
          const filterCount = Object.keys(view.filters).length
          return (
            <div key={view.id} className="group flex items-center gap-3 rounded-lg bg-white/[0.02] px-3 py-2.5 transition-colors hover:bg-white/[0.04]">
              <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${meta.bg} ${meta.color}`}>
                {meta.label.slice(0, 3).toUpperCase()}
              </span>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-medium text-gray-300 truncate block">{view.name}</span>
                <span className="text-[10px] text-gray-600 font-mono">
                  {filterCount} filter{filterCount !== 1 ? 's' : ''} &middot; {formatDate(view.createdAt)}
                </span>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => loadView(view.id)}
                  className="rounded p-1 text-gray-500 hover:bg-cyan-500/10 hover:text-cyan-400"
                  title="Load view"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                  </svg>
                </button>
                <button
                  onClick={() => { deleteView(view.id); toast('View deleted', 'info') }}
                  className="rounded p-1 text-gray-500 hover:bg-red-500/10 hover:text-red-400"
                  title="Delete view"
                >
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

// ---------------------------------------------------------------------------
// Panel: Bookmarked Campaigns
// ---------------------------------------------------------------------------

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
          <p className="text-xs text-gray-500">No bookmarked campaigns</p>
          <p className="max-w-xs text-[10px] text-gray-600">Bookmark campaigns from the campaign list or detail pages.</p>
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
            <button
              onClick={() => toggleBookmark(id)}
              className="rounded p-1 text-gray-600 opacity-0 group-hover:opacity-100 hover:bg-red-500/10 hover:text-red-400 transition-all"
              title="Remove bookmark"
            >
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

// ---------------------------------------------------------------------------
// Panel: Keyboard Shortcuts
// ---------------------------------------------------------------------------

const SHORTCUTS = [
  { keys: '⌘ K', description: 'Command palette' },
  { keys: '⌘ B', description: 'Toggle panels drawer' },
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

function KeyboardShortcutsPanel() {
  return (
    <PanelShell>
      <div className="space-y-1">
        {SHORTCUTS.map(s => (
          <div key={s.keys} className="flex items-center justify-between py-1.5 border-b border-gray-800/30 last:border-0">
            <span className="text-xs text-gray-400">{s.description}</span>
            <div className="flex items-center gap-1">
              {s.keys.split(' ').map((k, i) => (
                <kbd key={i} className="rounded border border-gray-700 bg-gray-800 px-1.5 py-0.5 text-[10px] font-mono text-gray-400">
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Panel: Layout Profiles (placeholder — shows profile info per page)
// ---------------------------------------------------------------------------

function LayoutProfilesPanel() {
  const pages = ['home', 'accounts', 'campaigns', 'network', 'entities', 'alerts']

  return (
    <PanelShell>
      <div className="space-y-2">
        <p className="text-[10px] text-gray-600">Saved layout profiles per page. Manage via the profile button in each page's header.</p>
        {pages.map(page => {
          const key = `dissipate:dockview_layout:${page}`
          const hasLayout = typeof window !== 'undefined' && localStorage.getItem(key) !== null
          return (
            <div key={page} className="flex items-center justify-between rounded-lg bg-white/[0.02] px-3 py-2">
              <span className="text-xs font-medium text-gray-300 capitalize">{page}</span>
              <span className={`text-[10px] font-mono ${hasLayout ? 'text-cyan-400' : 'text-gray-600'}`}>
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
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'saved-views': () => <SavedViewsPanel />,
  'bookmarked-campaigns': () => <BookmarkedCampaignsPanel />,
  'keyboard-shortcuts': () => <KeyboardShortcutsPanel />,
  'layout-profiles': () => <LayoutProfilesPanel />,
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const workspaceConfig: WorkspaceConfig = {
  pageId: 'workspace',
  title: 'Investigation Workspace',
  subtitle: 'Saved views, bookmarks, and configuration',
  components: panelComponents,
  panels: WORKSPACE_PANELS,
  presets: WORKSPACE_PRESETS,
  buildPreset: buildWorkspacePreset,
  defaultPreset: 'default',
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function WorkspacePage() {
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
      <div className="flex h-full items-center justify-center">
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

  return <Workspace config={workspaceConfig} />
}
