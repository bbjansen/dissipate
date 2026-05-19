'use client'

import { useMemo } from 'react'
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
} from 'recharts'
import type { Account } from './account.types'

interface Props {
  account: Account
}

interface RadarPoint {
  axis: string
  value: number
  fullMark: 1
}

function buildRadarData(account: Account): RadarPoint[] {
  const obsNormalized = Math.min((account.observation_count ?? 0) / 100, 1)
  const regularity = account.posting_regularity ?? 0
  const burst = account.burst_score ?? 0

  return [
    { axis: 'Automation', value: account.automation_score ?? 0, fullMark: 1 },
    { axis: 'Coordination', value: account.coordination_score ?? 0, fullMark: 1 },
    { axis: 'Regularity', value: Math.min(regularity, 1), fullMark: 1 },
    { axis: 'Burst', value: Math.min(burst, 1), fullMark: 1 },
    { axis: 'Volume', value: obsNormalized, fullMark: 1 },
  ]
}

export function BehaviorFingerprint({ account }: Props) {
  const data = useMemo(() => buildRadarData(account), [account])

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Behavior Fingerprint
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
          <PolarGrid stroke="#374151" />
          <PolarAngleAxis
            dataKey="axis"
            tick={{ fontSize: 9, fill: '#6b7280' }}
          />
          <Radar
            dataKey="value"
            stroke="#06b6d4"
            fill="#06b6d4"
            fillOpacity={0.2}
            strokeWidth={1.5}
            isAnimationActive={false}
          />
        </RadarChart>
      </ResponsiveContainer>
      <div className="mt-1 flex flex-wrap justify-center gap-3">
        {data.map((point) => (
          <span key={point.axis} className="text-[9px] text-content-muted">
            {point.axis}:{' '}
            <span className="font-mono tabular-nums text-content">
              {point.value.toFixed(2)}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}
