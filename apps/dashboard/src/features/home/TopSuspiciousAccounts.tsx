'use client'

import { useState, useEffect } from 'react'
import clsx from 'clsx'
import Link from 'next/link'
import type { Route } from 'next'
import { useTopSuspiciousAccounts } from './hooks/useStats'

function truncateHash(hash: string | null | undefined, len = 8): string {
  if (!hash) return '\u2014'
  if (hash.length <= len * 2 + 3) return hash
  return `${hash.slice(0, len)}\u2026${hash.slice(-len)}`
}

function getScoreLevel(score: number) {
  if (score >= 0.8) return { textClass: 'text-red-400', borderClass: 'border-l-red-500', barColor: '#ef4444' }
  if (score >= 0.6) return { textClass: 'text-orange-400', borderClass: 'border-l-orange-500', barColor: '#f97316' }
  if (score >= 0.4) return { textClass: 'text-amber-400', borderClass: 'border-l-amber-500', barColor: '#f59e0b' }
  return { textClass: 'text-cyan-400', borderClass: 'border-l-cyan-500/30', barColor: '#06b6d4' }
}

const PAGE_SIZE = 15

export function TopSuspiciousAccounts() {
  const [page, setPage] = useState(1)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const { data: result, isLoading, isError } = useTopSuspiciousAccounts(page, PAGE_SIZE)

  const accounts = result?.data ?? []
  const meta = result?.meta
  const totalPages = meta ? Math.ceil(meta.total / meta.limit) : 1

  const header = (
    <div className="mb-2 flex items-center justify-between shrink-0">
      <span className="text-[10px] font-mono text-content-muted">
        {meta ? `${meta.total.toLocaleString()} accounts` : ''}
      </span>
      <Link
        href={'/accounts?sort=coordination_score&order=desc' as Route}
        className="text-[10px] font-mono uppercase tracking-wider text-content-muted hover:text-accent transition-colors"
      >
        View All &rarr;
      </Link>
    </div>
  )

  if (isLoading) {
    return (
      <div>
        {header}
        <div className="space-y-1">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded bg-surface-secondary/50" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div>
        {header}
        <p className="text-xs text-red-400 font-mono">Failed to load accounts</p>
      </div>
    )
  }

  return (
    <div suppressHydrationWarning>
      {header}

      {/* Column headers */}
      <div className="grid grid-cols-12 gap-2 px-3 pb-1">
        <span className="col-span-1 text-[9px] font-mono uppercase text-content-muted">#</span>
        <span className="col-span-4 text-[9px] font-mono uppercase text-content-muted">Account</span>
        <span className="col-span-2 text-[9px] font-mono uppercase text-content-muted">Platform</span>
        <span className="col-span-3 text-[9px] font-mono uppercase text-content-muted text-right">Coord.</span>
        <span className="col-span-2 text-[9px] font-mono uppercase text-content-muted text-right">Obs</span>
      </div>

      {/* Rows */}
      <div className="space-y-0.5">
        {accounts.map((account, idx) => {
          const score = account.coordination_score ?? 0
          const level = getScoreLevel(score)
          const rank = (page - 1) * PAGE_SIZE + idx + 1

          return (
            <Link
              key={account.platform_author_id}
              href={`/accounts/${account.platform_author_id}` as Route}
              className={clsx(
                'group grid grid-cols-12 gap-2 items-center rounded px-3 py-1.5 border-l-2 transition-colors',
                level.borderClass,
                'hover:bg-white/[0.04]',
              )}
            >
              <span className="col-span-1 text-[9px] font-mono text-content-muted">{rank}</span>
              <span className="col-span-4 font-mono text-[11px] text-blue-400 group-hover:text-blue-300 truncate">
                {truncateHash(account.platform_author_id)}
              </span>
              <span className="col-span-2 text-[10px] text-content-muted font-mono uppercase">
                {account.platform}
              </span>
              <div className="col-span-3 flex items-center justify-end gap-1.5">
                <div className="w-12 h-1 rounded-full bg-surface-secondary overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.round(score * 100)}%`, backgroundColor: level.barColor }} />
                </div>
                <span className={clsx('font-mono text-[10px] font-bold tabular-nums w-7 text-right', level.textClass)}>
                  {Math.round(score * 100)}%
                </span>
              </div>
              <span className="col-span-2 text-[10px] font-mono text-content-secondary text-right tabular-nums">
                {account.observation_count.toLocaleString()}
              </span>
            </Link>
          )
        })}
      </div>

      {/* Pagination — client only to avoid hydration mismatch */}
      {mounted && totalPages > 1 && (
        <div className="mt-2 flex items-center justify-center gap-1">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="rounded px-2 py-0.5 text-[10px] font-mono text-content-secondary hover:bg-surface-secondary disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          >
            Prev
          </button>
          {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
            const p = totalPages <= 7 ? i + 1 : page <= 4 ? i + 1 : Math.min(page - 3 + i, totalPages)
            return (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={clsx(
                  'rounded px-1.5 py-0.5 text-[10px] font-mono transition-colors',
                  p === page ? 'bg-cyan-500/20 text-accent' : 'text-content-muted hover:bg-white/[0.04]',
                )}
              >
                {p}
              </button>
            )
          })}
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="rounded px-2 py-0.5 text-[10px] font-mono text-content-secondary hover:bg-surface-secondary disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
