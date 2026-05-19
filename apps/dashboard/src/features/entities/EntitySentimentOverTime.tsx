'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { apiClient } from '@/shared/api/api.client'

interface ObservationSummary {
  observation_id: string
  observed_at: string
  sentiment?: string | null
}

interface DayBucket {
  label: string
  date: string
  positive: number
  negative: number
  neutral: number
  mixed: number
}

const SENTIMENT_COLORS: Record<string, string> = {
  positive: '#22c55e',
  negative: '#ef4444',
  neutral: '#6b7280',
  mixed: '#eab308',
}

const SENTIMENT_ORDER = ['negative', 'neutral', 'mixed', 'positive'] as const

function buildSentimentTimeline(observations: ObservationSummary[]): DayBucket[] {
  if (observations.length === 0) return []

  // Find date range from data
  const dates = observations.map((o) => new Date(o.observed_at).getTime())
  const minDate = Math.min(...dates)
  const maxDate = Math.max(...dates)

  // Build daily buckets from earliest to latest (max 90 days)
  const dayMs = 86_400_000
  const startDay = new Date(minDate)
  startDay.setHours(0, 0, 0, 0)
  const endDay = new Date(maxDate)
  endDay.setHours(23, 59, 59, 999)

  const totalDays = Math.min(
    90,
    Math.ceil((endDay.getTime() - startDay.getTime()) / dayMs) + 1,
  )

  const adjustedStart =
    totalDays === 90
      ? new Date(endDay.getTime() - 90 * dayMs)
      : startDay

  const bucketMap = new Map<string, DayBucket>()
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(adjustedStart.getTime() + i * dayMs)
    const key = d.toISOString().slice(0, 10)
    bucketMap.set(key, {
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      date: key,
      positive: 0,
      negative: 0,
      neutral: 0,
      mixed: 0,
    })
  }

  for (const obs of observations) {
    const dayKey = new Date(obs.observed_at).toISOString().slice(0, 10)
    const bucket = bucketMap.get(dayKey)
    if (bucket) {
      const sentiment = (obs.sentiment ?? 'neutral').toLowerCase()
      switch (sentiment) {
        case 'positive':
          bucket.positive++
          break
        case 'negative':
          bucket.negative++
          break
        case 'mixed':
          bucket.mixed++
          break
        default:
          bucket.neutral++
          break
      }
    }
  }

  return Array.from(bucketMap.values())
}

function SentimentTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((sum, p) => sum + p.value, 0)
  return (
    <div className="rounded-md border border-border bg-gray-800 px-3 py-2 shadow-xl text-xs">
      <p className="text-[10px] font-mono uppercase tracking-wider text-content-muted mb-1">
        {label}
      </p>
      {payload
        .slice()
        .reverse()
        .map((p) => (
          <div
            key={p.name}
            className="flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-sm"
                style={{ backgroundColor: p.color }}
              />
              <span className="text-[10px] text-content-secondary capitalize">
                {p.name}
              </span>
            </div>
            <span
              className="text-xs font-bold font-mono"
              style={{ color: p.color }}
            >
              {p.value}
            </span>
          </div>
        ))}
      <div className="mt-1 border-t border-border/40 pt-1 flex items-center justify-between">
        <span className="text-[10px] text-content-muted">Total</span>
        <span className="text-xs font-bold font-mono text-content">
          {total}
        </span>
      </div>
    </div>
  )
}

interface Props {
  entityId: string
}

export function EntitySentimentOverTime({ entityId }: Props) {
  const { data, isLoading, isError } = useQuery<ObservationSummary[]>({
    queryKey: ['entities', entityId, 'observations'],
    queryFn: () =>
      apiClient<ObservationSummary[]>(
        `/entities/${encodeURIComponent(entityId)}/observations`,
      ),
    enabled: !!entityId,
    staleTime: 30_000,
  })

  const timeline = useMemo(() => buildSentimentTimeline(data ?? []), [data])

  if (isLoading) {
    return (
      <div className="h-full w-full p-4">
        <div className="h-4 w-40 animate-pulse rounded bg-gray-800 mb-3" />
        <div className="h-44 animate-pulse rounded bg-gray-800/50" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="h-full w-full p-4">
        <p className="text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load observation data
        </p>
      </div>
    )
  }

  if (timeline.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <div className="text-center">
          <svg
            className="mx-auto h-8 w-8 text-gray-700 mb-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5"
            />
          </svg>
          <p className="text-xs text-content-muted">
            No observation data for sentiment analysis
          </p>
          <p className="mt-1 text-[10px] text-gray-700">
            Sentiment data will appear when observations are linked
          </p>
        </div>
      </div>
    )
  }

  // Determine tick interval based on data size
  const tickInterval = timeline.length > 30 ? Math.ceil(timeline.length / 10) : undefined

  return (
    <div className="h-full w-full p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
          Sentiment Distribution Over Time
        </p>
        <div className="flex items-center gap-3">
          {SENTIMENT_ORDER.slice()
            .reverse()
            .map((sev) => (
              <div key={sev} className="flex items-center gap-1">
                <span
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ backgroundColor: SENTIMENT_COLORS[sev] }}
                />
                <span className="text-[10px] text-content-muted capitalize">
                  {sev}
                </span>
              </div>
            ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={200}>
        <AreaChart
          data={timeline}
          margin={{ top: 4, right: 4, bottom: 0, left: -8 }}
        >
          <defs>
            {SENTIMENT_ORDER.map((sentiment) => (
              <linearGradient
                key={sentiment}
                id={`sent-${sentiment}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={SENTIMENT_COLORS[sentiment]}
                  stopOpacity={0.4}
                />
                <stop
                  offset="100%"
                  stopColor={SENTIMENT_COLORS[sentiment]}
                  stopOpacity={0.05}
                />
              </linearGradient>
            ))}
          </defs>
          <XAxis
            dataKey="label"
            tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
            tickLine={false}
            axisLine={false}
            interval={tickInterval}
          />
          <YAxis
            tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
            tickLine={false}
            axisLine={false}
            width={30}
            allowDecimals={false}
          />
          <Tooltip content={<SentimentTooltip />} />
          {SENTIMENT_ORDER.map((sentiment) => (
            <Area
              key={sentiment}
              type="monotone"
              dataKey={sentiment}
              stackId="sentiment"
              stroke={SENTIMENT_COLORS[sentiment]}
              strokeWidth={1.5}
              fill={`url(#sent-${sentiment})`}
              animationDuration={600}
              animationEasing="ease-out"
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
