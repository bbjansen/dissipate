'use client'

import { useMemo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { useAccountObservations } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

interface LangEntry {
  language: string
  label: string
  count: number
}

interface TooltipPayloadEntry {
  payload: LangEntry
  value: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: TooltipPayloadEntry[]
}

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  ru: 'Russian',
  zh: 'Chinese',
  ar: 'Arabic',
  ja: 'Japanese',
  ko: 'Korean',
  hi: 'Hindi',
  tr: 'Turkish',
  nl: 'Dutch',
  it: 'Italian',
  pl: 'Polish',
  uk: 'Ukrainian',
  sv: 'Swedish',
  da: 'Danish',
  fi: 'Finnish',
  no: 'Norwegian',
}

function formatLangLabel(code: string): string {
  return LANGUAGE_LABELS[code] ?? code.toUpperCase()
}

function ChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const entry = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 text-xs shadow-xl">
      <p className="mb-1 text-xs font-semibold text-content-secondary">{entry.label}</p>
      <p className="font-mono tabular-nums text-xs font-semibold text-content">
        {entry.count} observation{entry.count !== 1 ? 's' : ''}
      </p>
    </div>
  )
}

export function AccountLanguageProfile({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId)

  const languages = useMemo<LangEntry[]>(() => {
    const observations = data?.items ?? []
    const counts: Record<string, number> = {}

    for (const obs of observations) {
      const lang = obs.language
      if (lang && lang !== 'unknown' && lang !== 'und') {
        counts[lang] = (counts[lang] ?? 0) + 1
      }
    }

    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([language, count]) => ({
        language,
        label: formatLangLabel(language),
        count,
      }))
  }, [data])

  if (isLoading) {
    return <LoadingSkeleton count={1} className="h-36" />
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load language data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  if (languages.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-content-muted">
        No language data for this account.
      </p>
    )
  }

  // Single language: show as a prominent stat
  if (languages.length === 1) {
    const lang = languages[0]
    return (
      <div className="rounded-lg bg-white/[0.02] p-4">
        <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
          Language Profile
        </h3>
        <div className="flex items-center gap-3">
          <span className="rounded-md bg-cyan-900/40 px-3 py-1.5 text-sm font-semibold text-cyan-300">
            {lang.language.toUpperCase()}
          </span>
          <div>
            <p className="text-sm font-semibold text-content">{lang.label}</p>
            <p className="font-mono tabular-nums text-xs text-content-muted">
              {lang.count} observation{lang.count !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
      </div>
    )
  }

  // Multiple languages: horizontal bar chart
  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Language Profile
      </h3>
      <ResponsiveContainer width="100%" height={languages.length * 28 + 20}>
        <BarChart
          data={languages}
          layout="vertical"
          margin={{ top: 0, right: 10, bottom: 0, left: 0 }}
        >
          <XAxis
            type="number"
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
            width={80}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          />
          <Bar
            dataKey="count"
            radius={[0, 3, 3, 0]}
            maxBarSize={14}
            fill="#06b6d4"
            fillOpacity={0.8}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
