'use client'

import { useState, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  useInvestigationList,
  useCreateInvestigation,
  useDeleteInvestigation,
  type Investigation,
} from '@/features/investigations/hooks/useInvestigations'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30',
  in_progress: 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30',
  closed: 'bg-gray-500/15 text-content-secondary ring-1 ring-gray-500/30',
  archived: 'bg-gray-500/10 text-content-muted ring-1 ring-gray-500/20',
}

const STATUS_DOT_COLORS: Record<string, string> = {
  open: 'bg-cyan-400',
  in_progress: 'bg-amber-400',
  closed: 'bg-gray-400',
  archived: 'bg-gray-600',
}

const SEVERITY_STYLES: Record<string, string> = {
  low: 'bg-green-500/15 text-green-400',
  medium: 'bg-amber-500/15 text-amber-400',
  high: 'bg-orange-500/15 text-orange-400',
  critical: 'bg-red-500/15 text-red-400',
}

type SortKey = 'created_at' | 'item_count' | 'severity'
type SortOrder = 'asc' | 'desc'

const SEVERITY_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 }

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  return `${months}mo ago`
}

function formatStatus(s: string): string {
  return s.replace(/_/g, ' ')
}

// ---------------------------------------------------------------------------
// Summary Stats Bar
// ---------------------------------------------------------------------------

function SummaryStatsBar({ investigations }: { investigations: Investigation[] }) {
  const stats = useMemo(() => {
    const open = investigations.filter((i) => i.status === 'open').length
    const inProgress = investigations.filter((i) => i.status === 'in_progress').length
    const totalItems = investigations.reduce((sum, i) => sum + i.item_count, 0)
    const totalNotes = investigations.reduce((sum, i) => sum + i.note_count, 0)
    return { total: investigations.length, open, inProgress, totalItems, totalNotes }
  }, [investigations])

  const cells = [
    { label: 'Total', value: stats.total, color: 'text-content' },
    { label: 'Open', value: stats.open, color: 'text-cyan-400' },
    { label: 'In Progress', value: stats.inProgress, color: 'text-amber-400' },
    { label: 'Items', value: stats.totalItems, color: 'text-content' },
    { label: 'Notes', value: stats.totalNotes, color: 'text-content' },
  ]

  return (
    <div className="mb-5 flex items-center gap-1 rounded-lg bg-white/[0.02] px-1 py-1">
      {cells.map((cell) => (
        <div key={cell.label} className="flex flex-1 flex-col items-center gap-0.5 px-2 py-1.5">
          <span className={`font-mono tabular-nums text-xs font-bold ${cell.color}`}>
            {cell.value}
          </span>
          <span className="text-[9px] uppercase tracking-widest text-content-muted">{cell.label}</span>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Filters + Sort Bar
// ---------------------------------------------------------------------------

function FiltersBar({
  search, setSearch,
  statusFilter, setStatusFilter,
  severityFilter, setSeverityFilter,
  sortKey, setSortKey,
  sortOrder, setSortOrder,
}: {
  search: string
  setSearch: (s: string) => void
  statusFilter: string
  setStatusFilter: (s: string) => void
  severityFilter: string
  setSeverityFilter: (s: string) => void
  sortKey: SortKey
  setSortKey: (k: SortKey) => void
  sortOrder: SortOrder
  setSortOrder: (o: SortOrder) => void
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {/* Search */}
      <div className="relative flex-1 min-w-[160px]">
        <svg className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search investigations..."
          className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-1.5 pl-8 pr-3 text-xs text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20"
        />
      </div>

      {/* Status filter */}
      <select
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/40"
      >
        <option value="">All Status</option>
        <option value="open">Open</option>
        <option value="in_progress">In Progress</option>
        <option value="closed">Closed</option>
        <option value="archived">Archived</option>
      </select>

      {/* Severity filter */}
      <select
        value={severityFilter}
        onChange={(e) => setSeverityFilter(e.target.value)}
        className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/40"
      >
        <option value="">All Severity</option>
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
        <option value="critical">Critical</option>
      </select>

      {/* Sort */}
      <div className="flex items-center gap-1">
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/40"
        >
          <option value="created_at">Date</option>
          <option value="item_count">Items</option>
          <option value="severity">Severity</option>
        </select>
        <button
          type="button"
          onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
          className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-1.5 text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
          title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
        >
          {sortOrder === 'desc' ? (
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
            </svg>
          ) : (
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18" />
            </svg>
          )}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Investigation Card
// ---------------------------------------------------------------------------

function InvestigationCard({
  inv,
  onDelete,
}: {
  inv: Investigation
  onDelete: (id: string) => void
}) {
  const router = useRouter()
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => router.push(`/investigations/${inv.investigation_id}`)}
        className="group relative flex w-full flex-col gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4 text-left transition-all hover:bg-white/[0.04] hover:border-white/[0.1]"
      >
        {/* Row 1: status dot, name, severity badge, delete */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLORS[inv.status] ?? STATUS_DOT_COLORS.open}`} />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-xs font-medium text-content group-hover:text-white">
                {inv.name}
              </h3>
              {inv.description && (
                <p className="mt-0.5 line-clamp-2 text-xs text-content-muted">{inv.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${SEVERITY_STYLES[inv.severity] ?? SEVERITY_STYLES.medium}`}>
              {inv.severity}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setShowDeleteConfirm(true)
              }}
              className="rounded p-1 text-content-muted opacity-0 transition-all hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
              aria-label="Delete investigation"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
              </svg>
            </button>
          </div>
        </div>

        {/* Row 2: status badge + item type counts + note count */}
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_STYLES[inv.status] ?? STATUS_STYLES.open}`}>
            {formatStatus(inv.status)}
          </span>

          {/* Mini type icons with counts — only show item_count total since the list endpoint does not break down by type */}
          <div className="flex items-center gap-3 ml-1">
            <span className="flex items-center gap-1 text-[10px] text-content-muted">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
              <span className="font-mono tabular-nums">{inv.item_count}</span>
              <span className="text-content-muted">items</span>
            </span>
            <span className="flex items-center gap-1 text-[10px] text-content-muted">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
              </svg>
              <span className="font-mono tabular-nums">{inv.note_count}</span>
              <span className="text-content-muted">notes</span>
            </span>
          </div>
        </div>

        {/* Row 3: tags, lead analyst, date */}
        <div className="flex items-center gap-3 text-[10px] text-content-muted">
          {inv.tags && inv.tags.length > 0 && (
            <div className="flex items-center gap-1">
              {inv.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-content-secondary"
                >
                  {tag}
                </span>
              ))}
              {inv.tags.length > 3 && (
                <span className="text-[9px] text-content-muted">+{inv.tags.length - 3}</span>
              )}
            </div>
          )}
          {inv.lead_analyst && (
            <span className="flex items-center gap-1">
              <svg className="h-3 w-3 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
              <span className="text-content-secondary">{inv.lead_analyst}</span>
            </span>
          )}
          <span className="ml-auto font-mono tabular-nums">{formatRelative(inv.created_at)}</span>
        </div>
      </button>

      {/* Delete confirmation dialog */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) setShowDeleteConfirm(false) }}
        >
          <div className="w-full max-w-sm rounded-xl border border-white/[0.08] bg-surface-secondary p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-full bg-red-500/10 p-2">
                <svg className="h-4 w-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </div>
              <h3 className="text-xs font-semibold text-content">Delete Investigation</h3>
            </div>
            <p className="text-xs text-content-secondary leading-relaxed">
              Are you sure you want to delete <span className="font-medium text-content">{inv.name}</span>?
              This will permanently remove all evidence items and notes. This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-lg border border-white/[0.08] px-3.5 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(inv.investigation_id)
                  setShowDeleteConfirm(false)
                }}
                className="rounded-lg bg-red-500/20 px-3.5 py-1.5 text-xs font-medium text-red-400 ring-1 ring-red-500/30 transition-all hover:bg-red-500/30"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// New Investigation Modal
// ---------------------------------------------------------------------------

function NewInvestigationModal({
  onClose,
  onCreate,
  isPending,
}: {
  onClose: () => void
  onCreate: (data: { name: string; description?: string; severity?: string; tags?: string[] }) => void
  isPending: boolean
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState('medium')
  const [tagInput, setTagInput] = useState('')
  const [tags, setTags] = useState<string[]>([])

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) {
      e.preventDefault()
      const tag = tagInput.trim().toLowerCase()
      if (!tags.includes(tag)) {
        setTags([...tags, tag])
      }
      setTagInput('')
    }
    if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags(tags.slice(0, -1))
    }
  }

  const removeTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onCreate({
      name: name.trim(),
      description: description.trim() || undefined,
      severity,
      tags: tags.length > 0 ? tags : undefined,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-white/[0.08] bg-surface-secondary p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xs font-semibold text-content">New Investigation</h2>
        <p className="mt-1 text-xs text-content-muted">Create a new case to collect evidence and track findings.</p>

        <div className="mt-5 space-y-4">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bot Network Alpha"
              autoFocus
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the investigation..."
              rows={3}
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 resize-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
              Severity
            </label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-content outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
              Tags
            </label>
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1.5 focus-within:border-cyan-500/50 focus-within:ring-1 focus-within:ring-cyan-500/20 transition-colors">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-content"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="ml-0.5 text-content-muted hover:text-content"
                  >
                    <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder={tags.length === 0 ? 'Type and press Enter...' : ''}
                className="min-w-[80px] flex-1 bg-transparent py-0.5 text-xs text-content placeholder-content-muted outline-none"
              />
            </div>
            <p className="mt-1 text-[9px] text-content-muted">Press Enter or comma to add a tag</p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/[0.08] px-4 py-2 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || isPending}
            className="rounded-lg bg-cyan-500/20 px-4 py-2 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isPending ? 'Creating...' : 'Create Investigation'}
          </button>
        </div>
      </form>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Loading Skeleton
// ---------------------------------------------------------------------------

function InvestigationsLoadingSkeleton() {
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="h-5 w-40 animate-pulse rounded bg-gray-800" />
            <div className="mt-2 h-3 w-64 animate-pulse rounded bg-gray-800/60" />
          </div>
          <div className="h-8 w-36 animate-pulse rounded-lg bg-gray-800/40" />
        </div>

        {/* Stats skeleton */}
        <div className="mb-5 flex items-center gap-1 rounded-lg bg-white/[0.02] px-1 py-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1 px-2 py-2">
              <div className="h-4 w-8 animate-pulse rounded bg-gray-800" style={{ animationDelay: `${i * 80}ms` }} />
              <div className="h-2 w-12 animate-pulse rounded bg-gray-800/40" style={{ animationDelay: `${i * 80}ms` }} />
            </div>
          ))}
        </div>

        {/* Filter bar skeleton */}
        <div className="mb-4 flex items-center gap-2">
          <div className="h-7 flex-1 animate-pulse rounded-lg bg-gray-800/40" />
          <div className="h-7 w-24 animate-pulse rounded-lg bg-gray-800/40" />
          <div className="h-7 w-24 animate-pulse rounded-lg bg-gray-800/40" />
          <div className="h-7 w-20 animate-pulse rounded-lg bg-gray-800/40" />
        </div>

        {/* Card skeletons */}
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-lg border border-white/[0.04] bg-white/[0.02] p-4" style={{ animationDelay: `${i * 100}ms` }}>
              <div className="flex items-center gap-2.5">
                <div className="h-2 w-2 rounded-full bg-gray-800" />
                <div className="h-3.5 w-48 rounded bg-gray-800" />
                <div className="ml-auto h-5 w-14 rounded-full bg-gray-800/40" />
              </div>
              <div className="mt-3 flex gap-2">
                <div className="h-5 w-20 rounded-full bg-gray-800/40" />
                <div className="h-5 w-16 rounded-full bg-gray-800/40" />
              </div>
              <div className="mt-3 flex gap-4">
                <div className="h-3 w-16 rounded bg-gray-800/30" />
                <div className="h-3 w-16 rounded bg-gray-800/30" />
                <div className="ml-auto h-3 w-20 rounded bg-gray-800/30" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function InvestigationsPage() {
  const { data: investigations, isLoading, isError, refetch } = useInvestigationList()
  const createMutation = useCreateInvestigation()
  const deleteMutation = useDeleteInvestigation()
  const [showModal, setShowModal] = useState(false)

  // Filter + sort state
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('created_at')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')

  const handleCreate = useCallback(
    (data: { name: string; description?: string; severity?: string; tags?: string[] }) => {
      createMutation.mutate(data, {
        onSuccess: () => setShowModal(false),
      })
    },
    [createMutation],
  )

  const filteredAndSorted = useMemo(() => {
    if (!investigations) return []

    let filtered = investigations

    // Text search
    if (search) {
      const q = search.toLowerCase()
      filtered = filtered.filter(
        (inv) =>
          inv.name.toLowerCase().includes(q) ||
          (inv.description && inv.description.toLowerCase().includes(q)) ||
          (inv.tags && inv.tags.some((t) => t.toLowerCase().includes(q))) ||
          (inv.lead_analyst && inv.lead_analyst.toLowerCase().includes(q)),
      )
    }

    // Status filter
    if (statusFilter) {
      filtered = filtered.filter((inv) => inv.status === statusFilter)
    }

    // Severity filter
    if (severityFilter) {
      filtered = filtered.filter((inv) => inv.severity === severityFilter)
    }

    // Sort
    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case 'created_at':
          cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          break
        case 'item_count':
          cmp = a.item_count - b.item_count
          break
        case 'severity':
          cmp = (SEVERITY_RANK[a.severity] ?? 0) - (SEVERITY_RANK[b.severity] ?? 0)
          break
      }
      return sortOrder === 'asc' ? cmp : -cmp
    })

    return sorted
  }, [investigations, search, statusFilter, severityFilter, sortKey, sortOrder])

  if (isLoading) {
    return <InvestigationsLoadingSkeleton />
  }

  if (isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-12">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <p className="text-xs font-medium text-content">Unable to load investigations</p>
        <p className="mt-1 text-xs text-content-secondary">Check your connection and try again.</p>
        <button
          onClick={() => refetch()}
          className="mt-4 rounded-lg border border-white/[0.08] px-4 py-2 text-xs text-content transition-colors hover:bg-white/[0.04] hover:text-content"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-xs font-semibold uppercase tracking-wide text-content">Investigations</h1>
            <p className="mt-0.5 text-xs text-content-muted">
              Build cases, collect evidence, and track analyst findings
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-500/20 px-3.5 py-2 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            New Investigation
          </button>
        </div>

        {/* Summary Stats */}
        {investigations && investigations.length > 0 && (
          <SummaryStatsBar investigations={investigations} />
        )}

        {/* Filters + Sort */}
        {investigations && investigations.length > 0 && (
          <FiltersBar
            search={search}
            setSearch={setSearch}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            severityFilter={severityFilter}
            setSeverityFilter={setSeverityFilter}
            sortKey={sortKey}
            setSortKey={setSortKey}
            sortOrder={sortOrder}
            setSortOrder={setSortOrder}
          />
        )}

        {/* Investigation List */}
        {filteredAndSorted.length > 0 ? (
          <div className="space-y-3">
            {filteredAndSorted.map((inv) => (
              <InvestigationCard
                key={inv.investigation_id}
                inv={inv}
                onDelete={(id) => deleteMutation.mutate(id)}
              />
            ))}
          </div>
        ) : investigations && investigations.length > 0 ? (
          /* Filtered to zero results */
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.06] px-8 py-12 text-center">
            <svg className="h-8 w-8 text-gray-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z" />
            </svg>
            <p className="text-xs font-medium text-content">No matching investigations</p>
            <p className="mt-1 text-xs text-content-muted">Try adjusting your filters or search terms.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setStatusFilter('')
                setSeverityFilter('')
              }}
              className="mt-3 text-xs text-cyan-400 transition-colors hover:text-cyan-300"
            >
              Clear all filters
            </button>
          </div>
        ) : (
          /* Truly empty */
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.06] px-8 py-16 text-center">
            <div className="mb-4 rounded-full bg-gray-800/50 p-5">
              <svg className="h-10 w-10 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
            </div>
            <p className="text-xs font-medium text-content">No investigations yet</p>
            <p className="mt-2 max-w-sm text-xs text-content-muted">
              Create your first investigation to start collecting evidence, linking accounts, campaigns,
              and observations into structured cases.
            </p>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="mt-6 flex items-center gap-1.5 rounded-lg bg-cyan-500/20 px-4 py-2 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Create First Investigation
            </button>
          </div>
        )}
      </div>

      {showModal && (
        <NewInvestigationModal
          onClose={() => setShowModal(false)}
          onCreate={handleCreate}
          isPending={createMutation.isPending}
        />
      )}
    </div>
  )
}
