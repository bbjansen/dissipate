'use client'

import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  useInvestigation,
  useUpdateInvestigation,
  useAddItem,
  useRemoveItem,
  useTogglePin,
  useAddNote,
  useInvestigationTimeline,
  type InvestigationItem,
  type InvestigationNote,
  type TimelineEntry,
} from '@/features/investigations/hooks/useInvestigations'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_OPTIONS = ['open', 'in_progress', 'closed', 'archived'] as const
const SEVERITY_OPTIONS = ['low', 'medium', 'high', 'critical'] as const
const ITEM_TYPES = ['observation', 'account', 'campaign', 'entity', 'alert'] as const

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

const ITEM_TYPE_STYLES: Record<string, string> = {
  observation: 'bg-blue-500/15 text-blue-400',
  account: 'bg-emerald-500/15 text-emerald-400',
  campaign: 'bg-purple-500/15 text-purple-400',
  entity: 'bg-amber-500/15 text-amber-400',
  alert: 'bg-red-500/15 text-red-400',
}

const ITEM_TYPE_DOT_COLORS: Record<string, string> = {
  observation: 'border-blue-500/60 bg-blue-500/20',
  account: 'border-emerald-500/60 bg-emerald-500/20',
  campaign: 'border-purple-500/60 bg-purple-500/20',
  entity: 'border-amber-500/60 bg-amber-500/20',
  alert: 'border-red-500/60 bg-red-500/20',
}

const ITEM_TYPE_ICON_PATHS: Record<string, string> = {
  observation: 'M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  account: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
  campaign: 'M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5',
  entity: 'M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z',
  alert: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
}

const ITEM_TYPE_LINK_PREFIX: Record<string, string> = {
  observation: '/activity',
  account: '/accounts',
  campaign: '/campaigns',
  entity: '/entities',
  alert: '/alerts',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatStatus(s: string): string {
  return s.replace(/_/g, ' ')
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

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

function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

// ---------------------------------------------------------------------------
// Confirmation Dialog
// ---------------------------------------------------------------------------

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  confirmStyle,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  confirmLabel: string
  confirmStyle?: 'danger' | 'default'
  onConfirm: () => void
  onCancel: () => void
}) {
  const isDanger = confirmStyle === 'danger'
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div className="w-full max-w-sm rounded-xl border border-white/[0.08] bg-surface-secondary p-6 shadow-2xl">
        <div className="mb-3 flex items-center gap-2">
          <div className={`rounded-full p-2 ${isDanger ? 'bg-red-500/10' : 'bg-cyan-500/10'}`}>
            <svg className={`h-4 w-4 ${isDanger ? 'text-red-400' : 'text-cyan-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>
          <h3 className="text-xs font-semibold text-content">{title}</h3>
        </div>
        <p className="text-xs text-content-secondary leading-relaxed">{message}</p>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-white/[0.08] px-3.5 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ring-1 transition-all ${
              isDanger
                ? 'bg-red-500/20 text-red-400 ring-red-500/30 hover:bg-red-500/30'
                : 'bg-cyan-500/20 text-cyan-400 ring-cyan-500/30 hover:bg-cyan-500/30'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header / Controls
// ---------------------------------------------------------------------------

function InvestigationHeader({
  id,
  name,
  description,
  status,
  severity,
  leadAnalyst,
  createdAt,
  updatedAt,
  itemCount,
  noteCount,
  onUpdateStatus,
  onUpdateSeverity,
  onUpdateName,
}: {
  id: string
  name: string
  description: string | null
  status: string
  severity: string
  leadAnalyst: string
  createdAt: string
  updatedAt: string
  itemCount: number
  noteCount: number
  onUpdateStatus: (s: string) => void
  onUpdateSeverity: (s: string) => void
  onUpdateName: (name: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState(name)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editing])

  const commitNameEdit = () => {
    const trimmed = editName.trim()
    if (trimmed && trimmed !== name) {
      onUpdateName(trimmed)
    } else {
      setEditName(name)
    }
    setEditing(false)
  }

  return (
    <div className="border-b border-white/[0.06] bg-white/[0.01] px-6 py-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-3 mb-2">
        <Link
          href="/investigations"
          className="flex items-center gap-1 text-xs text-content-muted transition-colors hover:text-content"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
          </svg>
          Investigations
        </Link>
      </div>

      {/* Name + Controls row */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              ref={inputRef}
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={commitNameEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitNameEdit()
                if (e.key === 'Escape') { setEditName(name); setEditing(false) }
              }}
              className="w-full rounded border border-cyan-500/40 bg-transparent px-1 py-0.5 text-xs font-semibold text-content outline-none ring-1 ring-cyan-500/20"
            />
          ) : (
            <button
              type="button"
              onClick={() => { setEditName(name); setEditing(true) }}
              className="group flex items-center gap-1.5 text-xs font-semibold text-content transition-colors hover:text-white"
              title="Click to edit name"
            >
              {name}
              <svg className="h-3 w-3 text-content-muted opacity-0 transition-opacity group-hover:opacity-100" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
              </svg>
            </button>
          )}
          {description && (
            <p className="mt-1 text-xs text-content-muted">{description}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={status}
            onChange={(e) => onUpdateStatus(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-content outline-none transition-colors focus:border-cyan-500/50"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{formatStatus(s)}</option>
            ))}
          </select>
          <select
            value={severity}
            onChange={(e) => onUpdateSeverity(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-content outline-none transition-colors focus:border-cyan-500/50"
          >
            {SEVERITY_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Meta info row */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-content-muted">
        {leadAnalyst && (
          <span className="flex items-center gap-1">
            <svg className="h-3 w-3 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
            <span className="text-content-secondary">{leadAnalyst}</span>
          </span>
        )}
        <span className="flex items-center gap-1">
          <svg className="h-3 w-3 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
          </svg>
          Created <span className="font-mono tabular-nums text-content-secondary">{formatDate(createdAt)}</span>
        </span>
        <span className="flex items-center gap-1">
          Updated <span className="font-mono tabular-nums text-content-secondary">{formatRelative(updatedAt)}</span>
        </span>
        <span className="flex items-center gap-1 font-mono tabular-nums">
          <span className="text-content-secondary">{itemCount}</span> items
        </span>
        <span className="flex items-center gap-1 font-mono tabular-nums">
          <span className="text-content-secondary">{noteCount}</span> notes
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Evidence Board (Left Panel)
// ---------------------------------------------------------------------------

function EvidenceItem({
  item,
  onPin,
  onRemove,
}: {
  item: InvestigationItem
  onPin: () => void
  onRemove: () => void
}) {
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false)
  const linkPrefix = ITEM_TYPE_LINK_PREFIX[item.item_type]

  return (
    <>
      <div
        className={`group flex items-start gap-3 rounded-lg p-3 transition-all ${
          item.pinned
            ? 'border border-cyan-500/20 bg-cyan-500/[0.03]'
            : 'border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.04]'
        }`}
      >
        {item.pinned && (
          <svg className="mt-0.5 h-3 w-3 shrink-0 text-cyan-400" fill="currentColor" viewBox="0 0 24 24">
            <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
          </svg>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${ITEM_TYPE_STYLES[item.item_type] ?? 'bg-gray-500/15 text-content-secondary'}`}
            >
              {item.item_type}
            </span>
            <span className="truncate text-xs font-medium text-content">
              {item.label || item.item_id}
            </span>
            <span className="ml-auto shrink-0 text-[10px] font-mono tabular-nums text-content-muted">
              {formatRelative(item.added_at)}
            </span>
          </div>
          {item.notes && (
            <p className="mt-1 text-xs text-content-muted line-clamp-2">{item.notes}</p>
          )}
          <div className="mt-0.5 flex items-center gap-2">
            <p className="text-[10px] font-mono text-content-muted truncate">{item.item_id}</p>
            {linkPrefix && (
              <Link
                href={`${linkPrefix}/${item.item_id}`}
                onClick={(e) => e.stopPropagation()}
                className="text-[10px] text-cyan-500/60 transition-colors hover:text-cyan-400"
                title="View source"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                </svg>
              </Link>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={onPin}
            title={item.pinned ? 'Unpin' : 'Pin'}
            className="rounded p-1 text-content-muted transition-colors hover:bg-white/[0.06] hover:text-cyan-400"
          >
            <svg
              className="h-3 w-3"
              fill={item.pinned ? 'currentColor' : 'none'}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setShowRemoveConfirm(true)}
            className="rounded p-1 text-content-muted transition-colors hover:bg-red-500/10 hover:text-red-400"
            title="Remove evidence"
          >
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {showRemoveConfirm && (
        <ConfirmDialog
          title="Remove Evidence"
          message={`Remove "${item.label || item.item_id}" from this investigation? This does not delete the original item.`}
          confirmLabel="Remove"
          confirmStyle="danger"
          onConfirm={() => {
            onRemove()
            setShowRemoveConfirm(false)
          }}
          onCancel={() => setShowRemoveConfirm(false)}
        />
      )}
    </>
  )
}

function AddItemForm({ investigationId }: { investigationId: string }) {
  const addItem = useAddItem()
  const [itemType, setItemType] = useState<string>('observation')
  const [itemId, setItemId] = useState('')
  const [label, setLabel] = useState('')
  const [notes, setNotes] = useState('')
  const [expanded, setExpanded] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!itemId.trim()) return
    addItem.mutate(
      {
        investigationId,
        item_type: itemType,
        item_id: itemId.trim(),
        label: label.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          setItemId('')
          setLabel('')
          setNotes('')
          setExpanded(false)
        },
      },
    )
  }

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/[0.08] py-2.5 text-xs text-content-muted transition-colors hover:border-white/[0.15] hover:text-content"
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        Add Evidence
      </button>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3 space-y-2.5"
    >
      <div className="flex gap-2">
        <select
          value={itemType}
          onChange={(e) => setItemType(e.target.value)}
          className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-content outline-none"
        >
          {ITEM_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={itemId}
          onChange={(e) => setItemId(e.target.value)}
          placeholder="ID (UUID or identifier)"
          autoFocus
          className="flex-1 rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:border-cyan-500/50"
        />
      </div>
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="Label (optional)"
        className="w-full rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:border-cyan-500/50"
      />
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (optional)"
        rows={2}
        className="w-full rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:border-cyan-500/50 resize-none"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="rounded px-3 py-1.5 text-xs text-content-muted transition-colors hover:text-content"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!itemId.trim() || addItem.isPending}
          className="rounded bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30 disabled:opacity-40"
        >
          {addItem.isPending ? 'Adding...' : 'Add'}
        </button>
      </div>
    </form>
  )
}

function CollapsibleGroup({
  type,
  items,
  investigationId,
  defaultOpen,
}: {
  type: string
  items: InvestigationItem[]
  investigationId: string
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen ?? true)
  const removeItem = useRemoveItem()
  const togglePin = useTogglePin()

  const iconPath = ITEM_TYPE_ICON_PATHS[type]

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-white/[0.02]"
      >
        <svg
          className={`h-3 w-3 text-content-muted transition-transform ${open ? 'rotate-90' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
        {iconPath && (
          <svg
            className={`h-3 w-3 ${ITEM_TYPE_STYLES[type]?.includes('text-') ? ITEM_TYPE_STYLES[type].split(' ').find((c) => c.startsWith('text-')) : 'text-content-secondary'}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d={iconPath} />
          </svg>
        )}
        <span
          className={`inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${ITEM_TYPE_STYLES[type] ?? 'bg-gray-500/15 text-content-secondary'}`}
        >
          {type}s
        </span>
        <span className="font-mono tabular-nums text-[10px] text-content-muted">{items.length}</span>
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5 pl-2">
          {items.map((item) => (
            <EvidenceItem
              key={item.id}
              item={item}
              onPin={() => togglePin.mutate({ investigationId, itemId: item.id })}
              onRemove={() => removeItem.mutate({ investigationId, itemId: item.id })}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function EvidenceBoard({
  investigationId,
  items,
}: {
  investigationId: string
  items: InvestigationItem[]
}) {
  const removeItem = useRemoveItem()
  const togglePin = useTogglePin()

  const pinnedItems = useMemo(() => items.filter((i) => i.pinned), [items])
  const unpinnedItems = useMemo(() => items.filter((i) => !i.pinned), [items])

  const groupedItems = useMemo(() => {
    const groups: Record<string, InvestigationItem[]> = {}
    for (const item of unpinnedItems) {
      const key = item.item_type
      if (!groups[key]) groups[key] = []
      groups[key].push(item)
    }
    return groups
  }, [unpinnedItems])

  const typeOrder = ['observation', 'account', 'campaign', 'entity', 'alert']
  const sortedGroupKeys = Object.keys(groupedItems).sort(
    (a, b) => typeOrder.indexOf(a) - typeOrder.indexOf(b),
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-content-muted">
          Evidence Board
        </h2>
        <span className="text-[10px] font-mono tabular-nums text-content-muted">{items.length} items</span>
      </div>

      {/* Pinned items */}
      {pinnedItems.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-cyan-500">
            <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
              <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
            </svg>
            Pinned
          </div>
          {pinnedItems.map((item) => (
            <EvidenceItem
              key={item.id}
              item={item}
              onPin={() => togglePin.mutate({ investigationId, itemId: item.id })}
              onRemove={() => removeItem.mutate({ investigationId, itemId: item.id })}
            />
          ))}
        </div>
      )}

      {/* Grouped unpinned items with collapsible headers */}
      {sortedGroupKeys.map((type) => (
        <CollapsibleGroup
          key={type}
          type={type}
          items={groupedItems[type]}
          investigationId={investigationId}
          defaultOpen
        />
      ))}

      {items.length === 0 && (
        <div className="rounded-lg border border-dashed border-white/[0.06] px-6 py-8 text-center">
          <svg className="mx-auto h-8 w-8 text-gray-700 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
          <p className="text-xs text-content-muted">No evidence collected yet.</p>
          <p className="mt-1 text-[10px] text-content-muted">
            Add observations, accounts, campaigns, or entities to build your case.
          </p>
        </div>
      )}

      <AddItemForm investigationId={investigationId} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Notes + Timeline + Summary (Right Panel)
// ---------------------------------------------------------------------------

function NoteEntry({ note }: { note: InvestigationNote }) {
  return (
    <div className="rounded-lg bg-white/[0.02] p-3">
      <div className="flex items-center gap-2 mb-1.5">
        {/* Author avatar (initials) */}
        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-[8px] font-bold text-cyan-400">
          {getInitials(note.author || 'AN')}
        </div>
        <span className="text-[10px] font-medium text-content-secondary">{note.author || 'Analyst'}</span>
        <span className="ml-auto text-[10px] font-mono tabular-nums text-content-muted">
          {formatTimestamp(note.created_at)}
        </span>
      </div>
      <p className="text-xs text-content whitespace-pre-wrap leading-relaxed pl-7">{note.content}</p>
    </div>
  )
}

function AddNoteForm({ investigationId }: { investigationId: string }) {
  const addNote = useAddNote()
  const [content, setContent] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim()) return
    addNote.mutate(
      { investigationId, content: content.trim() },
      { onSuccess: () => setContent('') },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 border-t border-white/[0.04] pt-3">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Add a note..."
        rows={3}
        className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/50 resize-none"
      />
      <div className="mt-2 flex justify-end">
        <button
          type="submit"
          disabled={!content.trim() || addNote.isPending}
          className="rounded bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30 disabled:opacity-40"
        >
          {addNote.isPending ? 'Saving...' : 'Add Note'}
        </button>
      </div>
    </form>
  )
}

function TimelineView({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-white/[0.06] px-6 py-8 text-center">
        <p className="text-xs text-content-muted">Timeline is empty.</p>
        <p className="mt-1 text-[10px] text-content-muted">
          Add items or notes to see activity here.
        </p>
      </div>
    )
  }

  return (
    <div className="relative space-y-0">
      <div className="absolute left-[7px] top-2 bottom-2 w-px bg-white/[0.06]" />
      {entries.map((entry) => {
        const dotStyle =
          entry.entry_type === 'note'
            ? 'border-cyan-500/60 bg-cyan-500/20'
            : ITEM_TYPE_DOT_COLORS[entry.item_type ?? ''] ?? 'border-gray-600 bg-gray-800'

        return (
          <div key={entry.id} className="relative flex gap-3 py-2">
            <div
              className={`relative z-10 mt-1 h-[14px] w-[14px] shrink-0 rounded-full border-2 ${dotStyle}`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {entry.entry_type === 'item' && entry.item_type && (
                  <span
                    className={`inline-flex rounded px-1 py-0.5 text-[8px] font-bold uppercase tracking-wider ${ITEM_TYPE_STYLES[entry.item_type] ?? 'bg-gray-500/15 text-content-secondary'}`}
                  >
                    {entry.item_type}
                  </span>
                )}
                {entry.entry_type === 'note' && (
                  <span className="inline-flex rounded bg-cyan-500/15 px-1 py-0.5 text-[8px] font-bold uppercase tracking-wider text-cyan-400">
                    note
                  </span>
                )}
                <span className="truncate text-xs text-content">
                  {entry.entry_type === 'item'
                    ? entry.label || entry.item_id || 'Item added'
                    : entry.notes
                      ? entry.notes.slice(0, 80) + (entry.notes.length > 80 ? '...' : '')
                      : 'Note'}
                </span>
                <span className="ml-auto shrink-0 text-[9px] font-mono tabular-nums text-content-muted">
                  {formatRelative(entry.timestamp)}
                </span>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function SummaryView({
  items,
  notes,
  severity,
}: {
  items: InvestigationItem[]
  notes: InvestigationNote[]
  severity: string
}) {
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of items) {
      counts[item.item_type] = (counts[item.item_type] ?? 0) + 1
    }
    return counts
  }, [items])

  const dateRange = useMemo(() => {
    if (items.length === 0) return null
    const timestamps = items.map((i) => new Date(i.added_at).getTime())
    return {
      earliest: new Date(Math.min(...timestamps)),
      latest: new Date(Math.max(...timestamps)),
    }
  }, [items])

  // Extract top entities (most frequently mentioned labels)
  const topEntities = useMemo(() => {
    const labelCounts: Record<string, number> = {}
    for (const item of items) {
      if (item.label) {
        labelCounts[item.label] = (labelCounts[item.label] ?? 0) + 1
      }
    }
    return Object.entries(labelCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
  }, [items])

  const typeOrder = ['observation', 'account', 'campaign', 'entity', 'alert']

  return (
    <div className="space-y-4">
      {/* Severity */}
      <div className="rounded-lg bg-white/[0.02] p-3">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
          Severity
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.medium}`}
        >
          {severity}
        </span>
      </div>

      {/* Items by type */}
      <div className="rounded-lg bg-white/[0.02] p-3">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
          Evidence by Type
        </div>
        {items.length === 0 ? (
          <p className="text-xs text-content-muted">No items yet.</p>
        ) : (
          <div className="space-y-1.5">
            {typeOrder
              .filter((t) => typeCounts[t])
              .map((type) => {
                const count = typeCounts[type]
                const maxCount = Math.max(...Object.values(typeCounts))
                const pct = maxCount > 0 ? (count / maxCount) * 100 : 0

                return (
                  <div key={type} className="flex items-center gap-2">
                    <span
                      className={`w-16 text-right text-[10px] font-semibold uppercase tracking-wider ${ITEM_TYPE_STYLES[type]?.split(' ').find((c) => c.startsWith('text-')) ?? 'text-content-secondary'}`}
                    >
                      {type}
                    </span>
                    <div className="flex-1 h-[1.5px] rounded-full bg-white/[0.04] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${ITEM_TYPE_STYLES[type]?.split(' ').find((c) => c.startsWith('bg-'))?.replace('/15', '/40') ?? 'bg-gray-500/40'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-6 text-right font-mono tabular-nums text-[10px] text-content-secondary">
                      {count}
                    </span>
                  </div>
                )
              })}
          </div>
        )}
      </div>

      {/* Top entities */}
      {topEntities.length > 0 && (
        <div className="rounded-lg bg-white/[0.02] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
            Top Labels
          </div>
          <div className="space-y-1">
            {topEntities.map(([label, count]) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-content">{label}</span>
                <span className="shrink-0 font-mono tabular-nums text-[10px] text-content-muted">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Date range */}
      {dateRange && (
        <div className="rounded-lg bg-white/[0.02] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
            Evidence Date Range
          </div>
          <div className="flex items-center gap-2 text-xs text-content-secondary">
            <span className="font-mono tabular-nums">
              {formatDate(dateRange.earliest.toISOString())}
            </span>
            <span className="text-content-muted">&ndash;</span>
            <span className="font-mono tabular-nums">
              {formatDate(dateRange.latest.toISOString())}
            </span>
          </div>
        </div>
      )}

      {/* Analyst activity */}
      <div className="rounded-lg bg-white/[0.02] p-3">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
          Analyst Activity
        </div>
        <div className="flex items-center gap-4 text-xs text-content-secondary">
          <span className="font-mono tabular-nums">{notes.length} notes</span>
          <span className="font-mono tabular-nums">{items.filter((i) => i.pinned).length} pinned</span>
        </div>
      </div>
    </div>
  )
}

function NotesAndTimeline({
  investigationId,
  notes,
  items,
  severity,
}: {
  investigationId: string
  notes: InvestigationNote[]
  items: InvestigationItem[]
  severity: string
}) {
  const { data: timeline } = useInvestigationTimeline(investigationId)
  const [activeTab, setActiveTab] = useState<'notes' | 'timeline' | 'summary'>('notes')

  return (
    <div className="space-y-3">
      {/* Tabs */}
      <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.02] p-0.5">
        {(['notes', 'timeline', 'summary'] as const).map((tab) => {
          const label =
            tab === 'notes'
              ? `Notes (${notes.length})`
              : tab === 'timeline'
                ? `Timeline (${timeline?.length ?? 0})`
                : 'Summary'

          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex-1 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest transition-all ${
                activeTab === tab
                  ? 'bg-white/[0.06] text-content'
                  : 'text-content-muted hover:text-content'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      {/* Content */}
      {activeTab === 'notes' && (
        <div>
          <div className="space-y-2 max-h-[calc(100vh-420px)] overflow-y-auto pr-1">
            {notes.length > 0 ? (
              notes.map((note) => <NoteEntry key={note.id} note={note} />)
            ) : (
              <div className="rounded-lg border border-dashed border-white/[0.06] px-6 py-8 text-center">
                <p className="text-xs text-content-muted">No notes yet.</p>
                <p className="mt-1 text-[10px] text-content-muted">
                  Add analyst notes to document findings and theories.
                </p>
              </div>
            )}
          </div>
          <AddNoteForm investigationId={investigationId} />
        </div>
      )}

      {activeTab === 'timeline' && (
        <div className="max-h-[calc(100vh-360px)] overflow-y-auto pr-1">
          <TimelineView entries={timeline ?? []} />
        </div>
      )}

      {activeTab === 'summary' && (
        <div className="max-h-[calc(100vh-360px)] overflow-y-auto pr-1">
          <SummaryView items={items} notes={notes} severity={severity} />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Action Bar
// ---------------------------------------------------------------------------

function ActionBar({
  investigationId,
  investigationName,
  status,
  severity,
  items,
  notes,
  onClose,
  onArchive,
}: {
  investigationId: string
  investigationName: string
  status: string
  severity: string
  items: InvestigationItem[]
  notes: InvestigationNote[]
  onClose: () => void
  onArchive: () => void
}) {
  const [showCloseConfirm, setShowCloseConfirm] = useState(false)
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)

  const handleExport = useCallback(() => {
    const lines: string[] = []
    lines.push(`INVESTIGATION REPORT`)
    lines.push(`${'='.repeat(60)}`)
    lines.push(`Name: ${investigationName}`)
    lines.push(`Status: ${formatStatus(status)}`)
    lines.push(`Severity: ${severity}`)
    lines.push(`Total Evidence Items: ${items.length}`)
    lines.push(`Total Notes: ${notes.length}`)
    lines.push(`Exported: ${new Date().toISOString()}`)
    lines.push('')

    // Item type breakdown
    const typeCounts: Record<string, number> = {}
    for (const item of items) {
      typeCounts[item.item_type] = (typeCounts[item.item_type] ?? 0) + 1
    }
    lines.push(`EVIDENCE BREAKDOWN`)
    lines.push(`${'-'.repeat(40)}`)
    for (const [type, count] of Object.entries(typeCounts)) {
      lines.push(`  ${type}: ${count}`)
    }
    lines.push('')

    // Pinned items
    const pinned = items.filter((i) => i.pinned)
    if (pinned.length > 0) {
      lines.push(`PINNED ITEMS`)
      lines.push(`${'-'.repeat(40)}`)
      for (const item of pinned) {
        lines.push(`  [${item.item_type.toUpperCase()}] ${item.label || item.item_id}`)
        if (item.notes) lines.push(`    Notes: ${item.notes}`)
      }
      lines.push('')
    }

    // All items
    lines.push(`ALL EVIDENCE`)
    lines.push(`${'-'.repeat(40)}`)
    for (const item of items) {
      lines.push(`  [${item.item_type.toUpperCase()}] ${item.label || item.item_id} (${item.item_id})`)
      if (item.notes) lines.push(`    Notes: ${item.notes}`)
      lines.push(`    Added: ${formatTimestamp(item.added_at)}`)
    }
    lines.push('')

    // Notes
    if (notes.length > 0) {
      lines.push(`ANALYST NOTES`)
      lines.push(`${'-'.repeat(40)}`)
      for (const note of notes) {
        lines.push(`  [${formatTimestamp(note.created_at)}] ${note.author || 'Analyst'}:`)
        lines.push(`    ${note.content}`)
        lines.push('')
      }
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `investigation-${investigationId.slice(0, 8)}-report.txt`
    a.click()
    URL.revokeObjectURL(url)
  }, [investigationId, investigationName, status, severity, items, notes])

  const isClosed = status === 'closed'
  const isArchived = status === 'archived'

  return (
    <>
      <div className="flex items-center gap-2 border-t border-white/[0.06] bg-white/[0.01] px-6 py-3">
        {!isClosed && !isArchived && (
          <button
            type="button"
            onClick={() => setShowCloseConfirm(true)}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
          >
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Close Investigation
          </button>
        )}

        <button
          type="button"
          onClick={handleExport}
          className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
        >
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          Export Report
        </button>

        {!isArchived && (
          <button
            type="button"
            onClick={() => setShowArchiveConfirm(true)}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-content-muted transition-colors hover:bg-white/[0.04] hover:text-content-secondary"
          >
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
            </svg>
            Archive
          </button>
        )}
      </div>

      {showCloseConfirm && (
        <ConfirmDialog
          title="Close Investigation"
          message="Closing this investigation marks it as resolved. You can still view the evidence and notes but no new items can be added. This can be re-opened later."
          confirmLabel="Close Investigation"
          onConfirm={() => {
            onClose()
            setShowCloseConfirm(false)
          }}
          onCancel={() => setShowCloseConfirm(false)}
        />
      )}

      {showArchiveConfirm && (
        <ConfirmDialog
          title="Archive Investigation"
          message="Archiving moves this investigation out of active view. All data is preserved and it can be restored by changing the status."
          confirmLabel="Archive"
          onConfirm={() => {
            onArchive()
            setShowArchiveConfirm(false)
          }}
          onCancel={() => setShowArchiveConfirm(false)}
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Loading Skeleton
// ---------------------------------------------------------------------------

function DetailLoadingSkeleton() {
  return (
    <div className="flex h-full flex-col">
      {/* Header skeleton */}
      <div className="border-b border-white/[0.06] bg-white/[0.01] px-6 py-4">
        <div className="mb-2 h-3 w-24 animate-pulse rounded bg-gray-800/40" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="h-4 w-56 animate-pulse rounded bg-gray-800" />
            <div className="mt-2 h-3 w-80 animate-pulse rounded bg-gray-800/50" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-7 w-24 animate-pulse rounded-lg bg-gray-800/40" />
            <div className="h-7 w-20 animate-pulse rounded-lg bg-gray-800/40" />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-3 w-16 animate-pulse rounded bg-gray-800/30" style={{ animationDelay: `${i * 80}ms` }} />
          ))}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left panel skeleton */}
        <div className="w-[60%] border-r border-white/[0.06] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="h-3 w-24 animate-pulse rounded bg-gray-800/40" />
            <div className="h-3 w-12 animate-pulse rounded bg-gray-800/30" />
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-lg border border-white/[0.04] bg-white/[0.02] p-3" style={{ animationDelay: `${i * 100}ms` }}>
              <div className="flex items-center gap-2">
                <div className="h-4 w-16 rounded bg-gray-800/40" />
                <div className="h-3 w-32 rounded bg-gray-800" />
                <div className="ml-auto h-3 w-10 rounded bg-gray-800/30" />
              </div>
              <div className="mt-2 h-3 w-48 rounded bg-gray-800/30" />
            </div>
          ))}
        </div>

        {/* Right panel skeleton */}
        <div className="w-[40%] p-5 space-y-3">
          <div className="flex gap-0.5 rounded-lg bg-white/[0.02] p-0.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex-1 h-7 animate-pulse rounded-md bg-gray-800/30" />
            ))}
          </div>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-lg bg-white/[0.02] p-3" style={{ animationDelay: `${i * 100}ms` }}>
              <div className="flex items-center gap-2 mb-2">
                <div className="h-5 w-5 rounded-full bg-gray-800/40" />
                <div className="h-3 w-20 rounded bg-gray-800/40" />
                <div className="ml-auto h-3 w-16 rounded bg-gray-800/30" />
              </div>
              <div className="h-8 w-full rounded bg-gray-800/20" />
            </div>
          ))}
        </div>
      </div>

      {/* Action bar skeleton */}
      <div className="flex items-center gap-2 border-t border-white/[0.06] bg-white/[0.01] px-6 py-3">
        <div className="h-7 w-32 animate-pulse rounded-lg bg-gray-800/40" />
        <div className="h-7 w-28 animate-pulse rounded-lg bg-gray-800/40" />
        <div className="ml-auto h-7 w-20 animate-pulse rounded-lg bg-gray-800/30" />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function InvestigationDetailPage() {
  const params = useParams()
  const id = params.id as string
  const { data: investigation, isLoading, isError } = useInvestigation(id)
  const updateMutation = useUpdateInvestigation()

  if (isLoading) {
    return <DetailLoadingSkeleton />
  }

  if (isError || !investigation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-12">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <p className="text-xs font-medium text-content">Investigation not found</p>
        <p className="mt-1 text-xs text-content-muted">
          It may have been deleted or the ID is incorrect.
        </p>
        <Link
          href="/investigations"
          className="mt-4 rounded-lg border border-white/[0.08] px-4 py-2 text-xs text-content transition-colors hover:bg-white/[0.04] hover:text-content"
        >
          Back to Investigations
        </Link>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <InvestigationHeader
        id={id}
        name={investigation.name}
        description={investigation.description}
        status={investigation.status}
        severity={investigation.severity}
        leadAnalyst={investigation.lead_analyst}
        createdAt={investigation.created_at}
        updatedAt={investigation.updated_at}
        itemCount={investigation.items.length}
        noteCount={investigation.notes.length}
        onUpdateStatus={(status) => updateMutation.mutate({ id, status })}
        onUpdateSeverity={(severity) => updateMutation.mutate({ id, severity })}
        onUpdateName={(name) => updateMutation.mutate({ id, name })}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left: Evidence Board (60%) */}
        <div className="w-full lg:w-[60%] overflow-y-auto border-r border-white/[0.06] p-5">
          <EvidenceBoard investigationId={id} items={investigation.items} />
        </div>

        {/* Right: Notes + Timeline + Summary (40%) */}
        <div className="hidden lg:block lg:w-[40%] overflow-y-auto p-5">
          <NotesAndTimeline
            investigationId={id}
            notes={investigation.notes}
            items={investigation.items}
            severity={investigation.severity}
          />
        </div>
      </div>

      {/* Action Bar */}
      <ActionBar
        investigationId={id}
        investigationName={investigation.name}
        status={investigation.status}
        severity={investigation.severity}
        items={investigation.items}
        notes={investigation.notes}
        onClose={() => updateMutation.mutate({ id, status: 'closed' })}
        onArchive={() => updateMutation.mutate({ id, status: 'archived' })}
      />
    </div>
  )
}
