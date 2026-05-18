'use client'

import { useState, useEffect } from 'react'
import clsx from 'clsx'
import { useCollectorHealth, type CollectorHealthBucket } from './hooks/useStats'

const TIER_CONFIG: Record<
  string,
  { barColor: string; textColor: string; bgColor: string; dotColor: string }
> = {
  verified: {
    barColor: 'bg-emerald-500',
    textColor: 'text-emerald-400',
    bgColor: 'bg-emerald-500/10',
    dotColor: 'bg-emerald-400',
  },
  trusted: {
    barColor: 'bg-blue-500',
    textColor: 'text-blue-400',
    bgColor: 'bg-blue-500/10',
    dotColor: 'bg-blue-400',
  },
  unverified: {
    barColor: 'bg-amber-500',
    textColor: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    dotColor: 'bg-amber-400',
  },
  probation: {
    barColor: 'bg-red-500',
    textColor: 'text-red-400',
    bgColor: 'bg-red-500/10',
    dotColor: 'bg-red-400',
  },
}

const DEFAULT_TIER = {
  barColor: 'bg-gray-600',
  textColor: 'text-gray-400',
  bgColor: 'bg-gray-600/10',
  dotColor: 'bg-gray-400',
}

function TierBar({
  buckets,
  total,
}: {
  buckets: CollectorHealthBucket[]
  total: number
}) {
  const [animated, setAnimated] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 100)
    return () => clearTimeout(timer)
  }, [])

  if (total === 0) {
    return <div className="h-2 rounded-full bg-gray-800/60" />
  }

  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-gray-800/60">
      {buckets.map((b, i) => {
        const pct = (b.count / total) * 100
        if (pct === 0) return null
        const tier = TIER_CONFIG[b.trust_tier] ?? DEFAULT_TIER
        return (
          <div
            key={b.trust_tier}
            className={clsx('transition-all ease-out', tier.barColor)}
            style={{
              width: animated ? `${pct}%` : '0%',
              transitionDuration: `${600 + i * 150}ms`,
              transitionDelay: `${i * 100}ms`,
            }}
            title={`${b.trust_tier}: ${b.count} (${pct.toFixed(0)}%)`}
          />
        )
      })}
    </div>
  )
}

function AnimatedTierCards({
  data,
  total,
  panelHeader,
}: {
  data: CollectorHealthBucket[]
  total: number
  panelHeader: React.ReactNode
}) {
  const [animated, setAnimated] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 200)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      <div className="flex items-center justify-between">
        {panelHeader}
        <span className="font-mono text-xs text-gray-500">
          {total} active
        </span>
      </div>

      <div className="mt-3">
        <TierBar buckets={data} total={total} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {data.map((b, i) => {
          const tier = TIER_CONFIG[b.trust_tier] ?? DEFAULT_TIER
          const pct = total > 0 ? ((b.count / total) * 100).toFixed(0) : '0'

          return (
            <div
              key={b.trust_tier}
              className={clsx(
                'rounded-md border border-gray-800/40 px-3 py-2 transition-all ease-out',
                tier.bgColor,
                animated ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
              )}
              style={{
                transitionDuration: '500ms',
                transitionDelay: `${i * 120}ms`,
              }}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={clsx('inline-block h-1.5 w-1.5 rounded-full', tier.dotColor)}
                />
                <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500">
                  {b.trust_tier}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span
                  className={clsx(
                    'font-mono text-lg font-bold tabular-nums',
                    tier.textColor,
                  )}
                >
                  {b.count}
                </span>
                <span className="text-[10px] font-mono text-gray-600">
                  {pct}%
                </span>
              </div>
              <div className="mt-1 h-1 rounded-full bg-gray-800/60 overflow-hidden">
                <div
                  className={clsx('h-full rounded-full transition-all ease-out', tier.barColor)}
                  style={{
                    width: animated ? `${pct}%` : '0%',
                    transitionDuration: `${800 + i * 150}ms`,
                    transitionDelay: `${200 + i * 120}ms`,
                  }}
                />
              </div>
              <p className="mt-1 text-[10px] font-mono text-gray-600">
                avg {b.avg_trust_score.toFixed(2)}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function CollectorHealthSummary() {
  const { data, isLoading, isError } = useCollectorHealth()

  const panelHeader = (
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Collector Health
        </h2>
      </div>
    </div>
  )

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <div className="mt-3 h-2 animate-pulse rounded-full bg-gray-800/50" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <p className="mt-2 text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load collector data
        </p>
      </div>
    )
  }

  const total = data.reduce((sum, b) => sum + b.count, 0)

  return (
    <AnimatedTierCards data={data} total={total} panelHeader={panelHeader} />
  )
}
