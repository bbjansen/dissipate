'use client'

import { useRouter } from 'next/navigation'
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext'
import { ENTITY_TYPE_COLORS } from '@/features/entities/EntityGraph'

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function EntityCoOccurrencesPanelWrapper(_props: IDockviewPanelProps) {
  const { coOccurrences, coocLoading } = useEntityDetailContext()
  const router = useRouter()

  if (coocLoading) {
    return (
      <PanelShell>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
        ))}
      </PanelShell>
    )
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No co-occurring entities found
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell className="!p-0">
      <div className="max-h-full overflow-y-auto">
        <div className="divide-y divide-gray-800/40">
          {coOccurrences.map((cooc) => {
            const coocColor =
              ENTITY_TYPE_COLORS[cooc.entity_type] ?? '#6b7280'
            return (
              <button
                key={cooc.entity_id}
                onClick={() =>
                  router.push(
                    `/entities/${encodeURIComponent(cooc.entity_id)}`,
                  )
                }
                className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: coocColor }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-content">
                    {cooc.name ?? cooc.entity_name}
                  </p>
                  <span
                    className="text-[10px] font-medium uppercase tracking-wide"
                    style={{ color: coocColor }}
                  >
                    {formatTypeLabel(cooc.entity_type)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                    {cooc.co_occurrence_count.toLocaleString()}
                  </span>
                  <span className="block text-[10px] text-content-muted">
                    co-occurrences
                  </span>
                </div>
                <svg
                  className="h-4 w-4 shrink-0 text-content-muted"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
            )
          })}
        </div>
      </div>
    </PanelShell>
  )
}
