'use client'

import clsx from 'clsx'
import Link from 'next/link'
import type { Route } from 'next'
import { useTopSuspiciousAccounts } from './hooks/useStats'

function truncateHash(hash: string | null | undefined, len = 8): string {
  if (!hash) return '\u2014'
  if (hash.length <= len * 2 + 3) return hash
  return `${hash.slice(0, len)}\u2026${hash.slice(-len)}`
}

function getScoreLevel(score: number): {
  label: string
  textClass: string
  bgClass: string
  borderClass: string
} {
  if (score >= 0.8) {
    return {
      label: 'CRITICAL',
      textClass: 'text-red-400',
      bgClass: 'bg-red-500/8',
      borderClass: 'border-l-red-500',
    }
  }
  if (score >= 0.6) {
    return {
      label: 'HIGH',
      textClass: 'text-orange-400',
      bgClass: 'bg-orange-500/5',
      borderClass: 'border-l-orange-500',
    }
  }
  if (score >= 0.4) {
    return {
      label: 'MEDIUM',
      textClass: 'text-amber-400',
      bgClass: 'bg-amber-500/5',
      borderClass: 'border-l-amber-500',
    }
  }
  return {
    label: 'LOW',
    textClass: 'text-cyan-400',
    bgClass: '',
    borderClass: 'border-l-cyan-500/30',
  }
}

export function TopSuspiciousAccounts() {
  const { data, isLoading, isError } = useTopSuspiciousAccounts()

  const panelHeader = (
    <div className="mb-3 flex items-center justify-between">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Top Suspicious Accounts
        </h2>
        <p className="mt-0.5 text-[10px] text-gray-600 font-mono">
          Ranked by coordination score
        </p>
      </div>
      <Link
        href={'/accounts?sort=coordination_score&order=desc' as Route}
        className="text-[10px] font-mono uppercase tracking-wider text-gray-600 hover:text-cyan-400 transition-colors"
      >
        View All &rarr;
      </Link>
    </div>
  )

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-gray-800/50" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <p className="text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load accounts
        </p>
      </div>
    )
  }

  const accounts = data ?? []

  return (
    <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      {panelHeader}
      {accounts.length === 0 ? (
        <p className="text-xs text-gray-600 font-mono">No accounts flagged</p>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-12 gap-2 px-3 pb-1">
            <span className="col-span-4 text-[10px] font-mono uppercase tracking-wider text-gray-600">
              Account
            </span>
            <span className="col-span-2 text-[10px] font-mono uppercase tracking-wider text-gray-600">
              Platform
            </span>
            <span className="col-span-3 text-[10px] font-mono uppercase tracking-wider text-gray-600 text-right">
              Coord. Score
            </span>
            <span className="col-span-3 text-[10px] font-mono uppercase tracking-wider text-gray-600 text-right">
              Observations
            </span>
          </div>

          {accounts.map((account, idx) => {
            const score = account.coordination_score ?? 0
            const level = getScoreLevel(score)
            const scorePercent = Math.round(score * 100)

            return (
              <Link
                key={account.platform_author_id}
                href={`/accounts/${account.platform_author_id}` as Route}
                className={clsx(
                  'group grid grid-cols-12 gap-2 items-center rounded px-3 py-2.5 border-l-2 transition-all duration-150',
                  level.borderClass,
                  level.bgClass,
                  'hover:bg-gray-800/60',
                )}
              >
                <div className="col-span-4 flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono text-gray-600 w-3 shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-mono text-xs text-blue-400 group-hover:text-blue-300 truncate">
                    {truncateHash(account.platform_author_id)}
                  </span>
                </div>
                <span className="col-span-2 text-xs text-gray-500 font-mono uppercase">
                  {account.platform}
                </span>
                <div className="col-span-3 flex items-center justify-end gap-2">
                  <div className="hidden sm:block w-16 h-1.5 rounded-full bg-gray-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${scorePercent}%`,
                        backgroundColor:
                          score >= 0.8
                            ? '#ef4444'
                            : score >= 0.6
                              ? '#f97316'
                              : score >= 0.4
                                ? '#f59e0b'
                                : '#06b6d4',
                      }}
                    />
                  </div>
                  <span
                    className={clsx(
                      'font-mono text-xs font-bold tabular-nums',
                      level.textClass,
                    )}
                  >
                    {scorePercent}%
                  </span>
                </div>
                <span className="col-span-3 text-xs font-mono text-gray-400 text-right tabular-nums">
                  {account.observation_count.toLocaleString()}
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
