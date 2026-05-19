'use client'

import { useMemo } from 'react'
import type { ActivityFeedItem } from '@/features/home/hooks/useStats'

const THREAT_ORDER = ['actionable', 'explicit', 'veiled', 'implicit', 'none'] as const

const THREAT_CONFIG: Record<string, { color: string; bg: string }> = {
  actionable: { color: '#ef4444', bg: 'bg-red-500' },
  explicit: { color: '#f97316', bg: 'bg-orange-500' },
  veiled: { color: '#f59e0b', bg: 'bg-amber-500' },
  implicit: { color: '#eab308', bg: 'bg-yellow-500' },
  none: { color: '#6b7280', bg: 'bg-gray-500' },
}

function label(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase())
}

interface Props {
  items: ActivityFeedItem[]
}

export function ThreatLevelGauge({ items }: Props) {
  const { segments, total } = useMemo(() => {
    const counts: Record<string, number> = {}

    for (const item of items) {
      const lvl = item.threat_level ?? 'none'
      counts[lvl] = (counts[lvl] ?? 0) + 1
    }

    const t = items.length || 1

    const segs = THREAT_ORDER.map((key) => ({
      key,
      count: counts[key] ?? 0,
      pct: Math.round(((counts[key] ?? 0) / t) * 100),
      config: THREAT_CONFIG[key] ?? THREAT_CONFIG.none,
    })).filter((s) => s.count > 0)

    return { segments: segs, total: items.length }
  }, [items])

  if (segments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-xs text-content-muted">No threat data</p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col justify-center gap-4 px-2">
      {/* Stacked horizontal bar */}
      <div className="flex h-6 w-full overflow-hidden rounded-md">
        {segments.map((seg) => (
          <div
            key={seg.key}
            className="relative flex items-center justify-center transition-all"
            style={{
              width: `${(seg.count / total) * 100}%`,
              backgroundColor: seg.config.color,
              minWidth: seg.count > 0 ? 12 : 0,
            }}
          >
            {seg.pct >= 8 && (
              <span className="text-[9px] font-bold text-content/90">
                {seg.pct}%
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Legend rows */}
      <div className="flex flex-col gap-1.5">
        {segments.map((seg) => (
          <div key={seg.key} className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: seg.config.color }}
            />
            <span className="min-w-[70px] text-[11px] text-content-secondary">
              {label(seg.key)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-content">
              {seg.count}
            </span>
            <span className="text-[10px] text-content-muted">
              ({seg.pct}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
