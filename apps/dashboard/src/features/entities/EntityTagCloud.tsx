'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CoOccurrence } from './hooks/useEntities'
import { ENTITY_TYPE_COLORS } from './EntityGraph'

function entityColor(type: string | null | undefined): string {
  if (!type) return '#6b7280'
  return ENTITY_TYPE_COLORS[type] ?? '#6b7280'
}

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

const MIN_FONT_SIZE = 12
const MAX_FONT_SIZE = 36

interface Props {
  coOccurrences: CoOccurrence[]
}

export function EntityTagCloud({ coOccurrences }: Props) {
  const router = useRouter()
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const { tags, minCount, maxCount } = useMemo(() => {
    const sorted = [...coOccurrences].sort(
      (a, b) => b.co_occurrence_count - a.co_occurrence_count,
    )
    const min = sorted.length > 0 ? sorted[sorted.length - 1].co_occurrence_count : 0
    const max = sorted.length > 0 ? sorted[0].co_occurrence_count : 0
    return { tags: sorted, minCount: min, maxCount: max }
  }, [coOccurrences])

  function fontSize(count: number): number {
    if (maxCount === minCount) return (MIN_FONT_SIZE + MAX_FONT_SIZE) / 2
    const ratio = (count - minCount) / (maxCount - minCount)
    return MIN_FONT_SIZE + ratio * (MAX_FONT_SIZE - MIN_FONT_SIZE)
  }

  if (tags.length === 0) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-5">
        <div className="mb-3 flex items-center gap-2">
          <svg className="h-4 w-4 text-pink-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Entity Tag Cloud</h2>
        </div>
        <div className="flex h-32 items-center justify-center text-sm text-gray-600">
          No tag data available
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-pink-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Entity Tag Cloud</h2>
          <span className="ml-auto rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
            {tags.length}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-5 py-5">
        {tags.map((tag) => {
          const color = entityColor(tag.entity_type)
          const size = fontSize(tag.co_occurrence_count)
          const isHovered = hoveredId === tag.entity_id

          return (
            <div key={tag.entity_id} className="relative">
              <button
                onClick={() =>
                  router.push(`/entities/${encodeURIComponent(tag.entity_id)}`)
                }
                onMouseEnter={() => setHoveredId(tag.entity_id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer rounded-md px-1.5 py-0.5 transition-all duration-150"
                style={{
                  fontSize: size,
                  color,
                  lineHeight: 1.3,
                  opacity: isHovered ? 1 : 0.8,
                  backgroundColor: isHovered ? color + '18' : 'transparent',
                }}
              >
                {tag.name ?? tag.entity_name}
              </button>

              {/* Hover tooltip */}
              {isHovered && (
                <div
                  className="pointer-events-none absolute left-1/2 z-50"
                  style={{
                    bottom: '100%',
                    transform: 'translateX(-50%)',
                    marginBottom: 6,
                  }}
                >
                  <div className="whitespace-nowrap rounded-lg border border-gray-700/40 bg-gray-900/95 px-3 py-2 shadow-xl shadow-black/40 backdrop-blur-md">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="text-xs font-medium text-gray-200">
                        {tag.name ?? tag.entity_name}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-[10px]">
                      <span style={{ color }}>{formatTypeLabel(tag.entity_type)}</span>
                      <span className="text-gray-500">|</span>
                      <span className="font-mono text-amber-400">
                        {tag.co_occurrence_count.toLocaleString()} co-occurrences
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
