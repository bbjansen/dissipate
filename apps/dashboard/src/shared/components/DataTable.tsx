'use client'

import clsx from 'clsx'

/**
 * Shared data table components — 3 variants:
 *
 * 1. CompactTable — dense rows, minimal padding, for side panels (edges, entities in detail)
 * 2. DataTable    — standard table, sortable headers, pagination, for main list pages
 * 3. (Special)    — unique layouts stay custom (timeline, kanban, heatmap)
 */

// ── Shared primitives ───────────────────────────────────────────────

export function TableContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={clsx('overflow-x-auto rounded-lg', className)}>
      {children}
    </div>
  )
}

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <table className={clsx('w-full text-left text-xs', className)}>
      {children}
    </table>
  )
}

export function Thead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-b border-border bg-surface-card text-[9px] uppercase tracking-wider text-content-muted">
      {children}
    </thead>
  )
}

export function Th({ children, className, sortable, active, order, onClick }: {
  children: React.ReactNode
  className?: string
  sortable?: boolean
  active?: boolean
  order?: 'asc' | 'desc'
  onClick?: () => void
}) {
  if (!sortable) {
    return <th className={clsx('px-3 py-2 font-medium', className)}>{children}</th>
  }
  return (
    <th className={clsx('px-3 py-2 font-medium', className)}>
      <button onClick={onClick} className="flex items-center gap-1 transition-colors hover:text-content">
        {children}
        <span className={active ? 'text-cyan-400' : 'text-gray-700'}>
          {active ? (order === 'asc' ? '\u2191' : '\u2193') : '\u2195'}
        </span>
      </button>
    </th>
  )
}

export function Tbody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-border/30">{children}</tbody>
}

export function Tr({ children, className, onClick }: {
  children: React.ReactNode
  className?: string
  onClick?: () => void
}) {
  return (
    <tr
      className={clsx(
        'transition-colors hover:bg-white/[0.04]',
        onClick && 'cursor-pointer',
        className,
      )}
      onClick={onClick}
    >
      {children}
    </tr>
  )
}

export function Td({ children, className, mono, muted }: {
  children: React.ReactNode
  className?: string
  mono?: boolean
  muted?: boolean
}) {
  return (
    <td className={clsx(
      'px-3 py-2',
      mono && 'font-mono tabular-nums',
      muted ? 'text-content-muted' : 'text-content',
      className,
    )}>
      {children}
    </td>
  )
}

// ── Link cell (cyan, hoverable) ─────────────────────────────────────

export function TdLink({ children, onClick, className }: {
  children: React.ReactNode
  onClick?: (e: React.MouseEvent) => void
  className?: string
}) {
  return (
    <td className={clsx('px-3 py-2', className)}>
      <button
        onClick={onClick}
        className="font-mono text-xs text-cyan-400 transition-colors hover:text-cyan-300"
      >
        {children}
      </button>
    </td>
  )
}

// ── Score bar cell ──────────────────────────────────────────────────

const SCORE_COLORS = [
  { min: 0.8, text: 'text-red-400', bar: '#ef4444' },
  { min: 0.6, text: 'text-orange-400', bar: '#f97316' },
  { min: 0.4, text: 'text-amber-400', bar: '#f59e0b' },
  { min: 0, text: 'text-cyan-400', bar: '#06b6d4' },
]

function scoreStyle(value: number) {
  return SCORE_COLORS.find(c => value >= c.min) ?? SCORE_COLORS[3]
}

export function TdScore({ value, className }: { value: number; className?: string }) {
  const s = scoreStyle(value)
  const pct = Math.round(value * 100)
  return (
    <td className={clsx('px-3 py-2', className)}>
      <div className="flex items-center justify-end gap-1.5">
        <div className="w-12 h-[3px] rounded-full bg-gray-800 overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: s.bar }} />
        </div>
        <span className={clsx('font-mono text-[10px] font-bold tabular-nums w-7 text-right', s.text)}>
          {pct}%
        </span>
      </div>
    </td>
  )
}

// ── Badge cell ──────────────────────────────────────────────────────

export function TdBadge({ children, color, dotColor, className }: {
  children: React.ReactNode
  color?: string
  dotColor?: string
  className?: string
}) {
  return (
    <td className={clsx('px-3 py-2', className)}>
      <span className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
        color ?? 'bg-gray-800/50 text-content-secondary',
      )}>
        {dotColor && <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dotColor }} />}
        {children}
      </span>
    </td>
  )
}

// ── Pagination ──────────────────────────────────────────────────────

export function Pagination({ page, totalPages, onChange }: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null

  const pages: number[] = []
  const maxVisible = 7
  if (totalPages <= maxVisible) {
    for (let i = 1; i <= totalPages; i++) pages.push(i)
  } else {
    const start = Math.max(1, Math.min(page - 3, totalPages - maxVisible + 1))
    for (let i = start; i < start + maxVisible && i <= totalPages; i++) pages.push(i)
  }

  return (
    <div className="mt-3 flex items-center justify-center gap-0.5">
      <button
        onClick={() => onChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        className="rounded px-2 py-0.5 text-[10px] font-mono text-content-secondary hover:bg-white/[0.04] disabled:opacity-30 transition-colors"
      >
        Prev
      </button>
      {pages.map(p => (
        <button
          key={p}
          onClick={() => onChange(p)}
          className={clsx(
            'rounded px-1.5 py-0.5 text-[10px] font-mono transition-colors',
            p === page ? 'bg-cyan-500/15 text-cyan-400' : 'text-content-muted hover:bg-white/[0.04]',
          )}
        >
          {p}
        </button>
      ))}
      <button
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        className="rounded px-2 py-0.5 text-[10px] font-mono text-content-secondary hover:bg-white/[0.04] disabled:opacity-30 transition-colors"
      >
        Next
      </button>
    </div>
  )
}
