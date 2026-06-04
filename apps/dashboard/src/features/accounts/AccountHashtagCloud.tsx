'use client'

import { useMemo, useState } from 'react'
import { useAccountObservations } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

interface TagEntry {
  tag: string
  count: number
  size: number
}

const MIN_FONT = 11
const MAX_FONT = 28
const MAX_TAGS = 20

export function AccountHashtagCloud({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId)
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  const tags = useMemo<TagEntry[]>(() => {
    const observations = data?.items ?? []
    const counts: Record<string, number> = {}

    for (const obs of observations) {
      const hashtags = obs.hashtags ?? []
      for (const tag of hashtags) {
        const normalized = tag.toLowerCase().replace(/^#/, '')
        if (normalized) {
          counts[normalized] = (counts[normalized] ?? 0) + 1
        }
      }
    }

    const sorted = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_TAGS)

    if (sorted.length === 0) return []

    const maxCount = sorted[0][1]
    const minCount = sorted[sorted.length - 1][1]
    const range = maxCount - minCount || 1

    return sorted.map(([tag, count]) => ({
      tag,
      count,
      size: MIN_FONT + ((count - minCount) / range) * (MAX_FONT - MIN_FONT),
    }))
  }, [data])

  if (isLoading) {
    return <LoadingSkeleton count={1} className="h-36" />
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load hashtag data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  if (tags.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-content-muted">
        No hashtags found for this account.
      </p>
    )
  }

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Hashtag Cloud
      </h3>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {tags.map((entry) => {
          const isSelected = selectedTag === entry.tag
          const isDimmed = selectedTag !== null && !isSelected
          return (
            <button
              key={entry.tag}
              onClick={() => setSelectedTag(isSelected ? null : entry.tag)}
              className="transition-all duration-150"
              style={{
                fontSize: `${entry.size}px`,
                lineHeight: 1.2,
                color: isSelected
                  ? '#22d3ee'
                  : isDimmed
                    ? '#374151'
                    : '#9ca3af',
                fontWeight: entry.size >= 20 ? 600 : 400,
                opacity: isDimmed ? 0.4 : 1,
              }}
              title={`#${entry.tag} (${entry.count})`}
            >
              #{entry.tag}
            </button>
          )
        })}
      </div>
      {selectedTag !== null && (
        <div className="mt-3 border-t border-border pt-2">
          <span className="text-[10px] text-content-muted">
            <span className="font-semibold text-cyan-400">#{selectedTag}</span>
            {' '}appeared{' '}
            <span className="font-mono tabular-nums font-semibold text-content">
              {tags.find((t) => t.tag === selectedTag)?.count ?? 0}
            </span>{' '}
            time{(tags.find((t) => t.tag === selectedTag)?.count ?? 0) !== 1 ? 's' : ''}
          </span>
        </div>
      )}
    </div>
  )
}
