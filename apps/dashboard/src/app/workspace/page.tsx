'use client'

import { useMemo } from 'react'
import { useSavedViews, type SavedView } from '@/shared/hooks/useSavedViews.hook'
import { useToast } from '@/shared/components/ToastProvider'

const PAGE_META: Record<string, { label: string; color: string; bgColor: string }> = {
  '/campaigns': { label: 'Campaigns', color: 'text-blue-400', bgColor: 'bg-blue-500/15 border-blue-500/30' },
  '/accounts': { label: 'Accounts', color: 'text-emerald-400', bgColor: 'bg-emerald-500/15 border-emerald-500/30' },
  '/network': { label: 'Network', color: 'text-purple-400', bgColor: 'bg-purple-500/15 border-purple-500/30' },
  '/alerts': { label: 'Alerts', color: 'text-red-400', bgColor: 'bg-red-500/15 border-red-500/30' },
  '/entities': { label: 'Entities', color: 'text-amber-400', bgColor: 'bg-amber-500/15 border-amber-500/30' },
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatFilterSummary(filters: Record<string, string>): string {
  const entries = Object.entries(filters)
  if (entries.length === 0) return 'No filters'
  return entries
    .slice(0, 4)
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)
    .join(', ')
    + (entries.length > 4 ? ` +${entries.length - 4} more` : '')
}

export default function WorkspacePage() {
  const { views, loadView, deleteView, clearAll } = useSavedViews()
  const { toast } = useToast()

  const grouped = useMemo(() => {
    const groups = new Map<string, SavedView[]>()
    for (const view of views) {
      const existing = groups.get(view.page)
      if (existing) {
        existing.push(view)
      } else {
        groups.set(view.page, [view])
      }
    }
    return groups
  }, [views])

  const handleClearAll = () => {
    if (views.length === 0) return
    clearAll()
    toast('All saved views cleared', 'info')
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Investigation Workspace</h1>
          <p className="mt-1 text-sm text-gray-500">
            {views.length > 0
              ? `${views.length} saved view${views.length !== 1 ? 's' : ''} across ${grouped.size} page${grouped.size !== 1 ? 's' : ''}`
              : 'Save filter configurations from any page to build your workspace'}
          </p>
        </div>
        {views.length > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:border-red-500/50 hover:bg-red-500/20"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
            </svg>
            Clear All
          </button>
        )}
      </div>

      {/* Empty state */}
      {views.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-800 px-8 py-16 text-center">
          <div className="mb-4 rounded-full bg-gray-800/50 p-5">
            <svg className="h-10 w-10 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z" />
            </svg>
          </div>
          <p className="text-lg font-medium text-gray-300">No saved views yet</p>
          <p className="mt-2 max-w-sm text-sm text-gray-500">
            Use the &quot;Save View&quot; button on any filter bar across Campaigns, Accounts,
            Network, Entities, or Alerts to save your investigation configurations here.
          </p>
          <div className="mt-4 flex items-center gap-2 rounded-md bg-gray-800/50 px-3 py-2 text-xs text-gray-500">
            <kbd className="rounded bg-gray-700 px-1.5 py-0.5 font-mono text-gray-300">g</kbd>
            <kbd className="rounded bg-gray-700 px-1.5 py-0.5 font-mono text-gray-300">w</kbd>
            <span>to get here from anywhere</span>
          </div>
        </div>
      )}

      {/* Grouped views */}
      {Array.from(grouped.entries()).map(([page, pageViews]) => {
        const meta = PAGE_META[page] ?? { label: page, color: 'text-gray-400', bgColor: 'bg-gray-700/20 border-gray-600/30' }
        return (
          <div key={page} className="space-y-3">
            <div className="flex items-center gap-2">
              <span className={`text-sm font-semibold ${meta.color}`}>{meta.label}</span>
              <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-500">
                {pageViews.length}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pageViews.map(view => (
                <div
                  key={view.id}
                  className={`group rounded-xl border p-4 transition-all hover:shadow-lg hover:shadow-black/20 ${meta.bgColor}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-white">{view.name}</h3>
                      {view.description && (
                        <p className="mt-0.5 truncate text-xs text-gray-400">{view.description}</p>
                      )}
                    </div>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${meta.bgColor} ${meta.color}`}>
                      {meta.label.toUpperCase().slice(0, 3)}
                    </span>
                  </div>

                  {/* Filter summary */}
                  <p className="mt-2.5 truncate text-[11px] text-gray-500 font-mono">
                    {formatFilterSummary(view.filters)}
                  </p>

                  {/* Date */}
                  <p className="mt-1.5 text-[10px] text-gray-600">
                    Created {formatDate(view.createdAt)}
                  </p>

                  {/* Actions */}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadView(view.id)}
                      className="flex items-center gap-1.5 rounded-md bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                      </svg>
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => { deleteView(view.id); toast('View deleted', 'info') }}
                      className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-gray-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                      </svg>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
