'use client'

import { useState, useEffect } from 'react'
import { PieChart, Pie, Cell } from 'recharts'
import clsx from 'clsx'
import { useCollectorHealth, type CollectorHealthBucket } from './hooks/useStats'

const TIER_CONFIG: Record<
  string,
  { barColor: string; textColor: string; bgColor: string; dotColor: string; badgeColor: string; hex: string }
> = {
  trusted: {
    barColor: 'bg-emerald-500',
    textColor: 'text-emerald-400',
    bgColor: 'bg-emerald-500/10',
    dotColor: 'bg-emerald-400',
    badgeColor: 'bg-emerald-500/20 text-emerald-400 ring-emerald-500/30',
    hex: '#10b981',
  },
  verified: {
    barColor: 'bg-cyan-500',
    textColor: 'text-cyan-400',
    bgColor: 'bg-cyan-500/10',
    dotColor: 'bg-cyan-400',
    badgeColor: 'bg-cyan-500/20 text-cyan-400 ring-cyan-500/30',
    hex: '#06b6d4',
  },
  unverified: {
    barColor: 'bg-amber-500',
    textColor: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    dotColor: 'bg-amber-400',
    badgeColor: 'bg-amber-500/20 text-amber-400 ring-amber-500/30',
    hex: '#f59e0b',
  },
  probation: {
    barColor: 'bg-red-500',
    textColor: 'text-red-400',
    bgColor: 'bg-red-500/10',
    dotColor: 'bg-red-400',
    badgeColor: 'bg-red-500/20 text-red-400 ring-red-500/30',
    hex: '#ef4444',
  },
}

const DEFAULT_TIER = {
  barColor: 'bg-gray-600',
  textColor: 'text-content-secondary',
  bgColor: 'bg-gray-600/10',
  dotColor: 'bg-gray-400',
  badgeColor: 'bg-gray-600/20 text-content-secondary ring-gray-500/30',
  hex: '#4b5563',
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
    return <div className="h-2 rounded-full bg-surface-secondary/60" />
  }

  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-surface-secondary/60">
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

function TrustScoreGauge({
  score,
  tier,
  animated,
}: {
  score: number
  tier: typeof DEFAULT_TIER
  animated: boolean
}) {
  const pct = Math.round(score * 100)
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 rounded-full bg-surface-secondary/60 overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all ease-out', tier.barColor)}
          style={{
            width: animated ? `${pct}%` : '0%',
            transitionDuration: '800ms',
            transitionDelay: '200ms',
          }}
        />
      </div>
      <span className={clsx('text-[10px] font-mono tabular-nums', tier.textColor)}>
        {score.toFixed(2)}
      </span>
    </div>
  )
}

function SingleCollectorCard({
  bucket,
}: {
  bucket: CollectorHealthBucket
}) {
  const [animated, setAnimated] = useState(false)
  const tier = TIER_CONFIG[bucket.trust_tier] ?? DEFAULT_TIER

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 200)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="">
      <div className="flex items-center justify-end">
        <span
          className={clsx(
            'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1 ring-inset',
            tier.badgeColor,
          )}
        >
          {bucket.trust_tier}
        </span>
      </div>

      <div
        className={clsx(
          'mt-2 flex items-center gap-4 transition-all ease-out',
          animated ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        )}
        style={{ transitionDuration: '500ms' }}
      >
        <div className="flex items-baseline gap-1.5">
          <span className={clsx('font-mono text-lg font-bold tabular-nums', tier.textColor)}>
            {bucket.count}
          </span>
          <span className="text-[10px] text-content-muted">
            collector{bucket.count !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="h-6 w-px bg-surface-secondary" />

        <div className="flex-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-content-muted">
            Trust Score
          </span>
          <TrustScoreGauge score={bucket.avg_trust_score} tier={tier} animated={animated} />
        </div>
      </div>
    </div>
  )
}

function TierRingGauge({ value, total, hex }: { value: number; total: number; hex: string }) {
  const pct = total > 0 ? value / total : 0
  const data = [
    { name: 'value', v: pct },
    { name: 'rest', v: 1 - pct },
  ]
  return (
    <PieChart width={40} height={40}>
      <Pie
        data={data}
        cx={20}
        cy={20}
        innerRadius={14}
        outerRadius={18}
        dataKey="v"
        startAngle={90}
        endAngle={-270}
        stroke="none"
        isAnimationActive
        animationDuration={800}
      >
        <Cell fill={hex} />
        <Cell fill="#1f2937" />
      </Pie>
    </PieChart>
  )
}

function AnimatedTierCards({
  data,
  total,
}: {
  data: CollectorHealthBucket[]
  total: number
}) {
  const [animated, setAnimated] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 200)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="">
      <div className="flex items-center justify-end">
        <span className="font-mono text-xs text-content-muted">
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
                'rounded-lg bg-white/[0.02] px-3 py-2 transition-all ease-out',
                animated ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
              )}
              style={{
                transitionDuration: '500ms',
                transitionDelay: `${i * 120}ms`,
              }}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={clsx(
                    'inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1 ring-inset',
                    tier.badgeColor,
                  )}
                >
                  {b.trust_tier}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                <TierRingGauge value={b.count} total={total} hex={tier.hex} />
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={clsx(
                      'font-mono text-lg font-bold tabular-nums',
                      tier.textColor,
                    )}
                  >
                    {b.count}
                  </span>
                  <span className="text-[10px] font-mono text-content-muted">
                    {pct}%
                  </span>
                </div>
              </div>
              <div className="mt-1">
                <TrustScoreGauge score={b.avg_trust_score} tier={tier} animated={animated} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function CollectorHealthSummary() {
  const { data, isLoading, isError } = useCollectorHealth()

  if (isLoading) {
    return (
      <div className="">
        <div className="mt-3 h-2 animate-pulse rounded-full bg-surface-secondary/50" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="">
        <p className="mt-2 text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load collector data
        </p>
      </div>
    )
  }

  const total = data.reduce((sum, b) => sum + b.count, 0)
  const isSingleTier = data.length === 1

  if (isSingleTier) {
    return <SingleCollectorCard bucket={data[0]} />
  }

  return (
    <AnimatedTierCards data={data} total={total} />
  )
}
