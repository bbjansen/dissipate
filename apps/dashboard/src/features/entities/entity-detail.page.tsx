'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback'
import {
  useEntityDetailContext,
} from '@/features/entities/EntityDetailContext'
import {
  ENTITY_DETAIL_PANELS,
  ENTITY_DETAIL_PRESETS,
  buildEntityDetailPreset,
  guestPanels,
} from '@/features/entities/entity-detail.workspace'
import { panelComponents } from './panels/detail'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '--'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

// ---------------------------------------------------------------------------
// Lazy-loaded workspace
// ---------------------------------------------------------------------------

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
)

// ---------------------------------------------------------------------------
// Header stats
// ---------------------------------------------------------------------------

function EntityHeaderStats() {
  const { entity, typeColor } = useEntityDetailContext()
  if (!entity) return null

  return (
    <>
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium"
        style={{ backgroundColor: typeColor + '25', color: typeColor }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: typeColor }} />
        {formatTypeLabel(entity.entity_type ?? entity.type)}
      </span>
      <span className="h-3 w-px bg-gray-800" />
      <span className="text-[10px] font-bold font-mono tabular-nums text-[var(--accent-primary)]">
        {entity.mention_count.toLocaleString()}
      </span>
      <span className="text-[10px] text-[var(--text-muted)]">mentions</span>
      <span className="h-3 w-px bg-gray-800" />
      <span className="text-[10px] text-[var(--text-muted)]" title={entity.first_seen_at}>
        First seen {formatDate(entity.first_seen_at)}
      </span>
      <span className="h-3 w-px bg-gray-800" />
      <span className="text-[10px] text-[var(--text-muted)]" title={entity.last_seen_at}>
        Last seen {formatDate(entity.last_seen_at)}
      </span>
      {entity.aliases && entity.aliases.length > 0 && (
        <>
          <span className="h-3 w-px bg-gray-800" />
          {entity.aliases.slice(0, 3).map((alias) => (
            <span key={alias} className="rounded bg-gray-800/80 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
              {alias}
            </span>
          ))}
          {entity.aliases.length > 3 && (
            <span className="text-[10px] text-[var(--text-muted)]">+{entity.aliases.length - 3}</span>
          )}
        </>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Inner page -- needs context to build workspace config
// ---------------------------------------------------------------------------

export function EntityDetailPageInner({ entityId }: { entityId: string }) {
  const { entity, isLoading, isError, refetch } = useEntityDetailContext()
  const router = useRouter()

  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `entity-${entityId}`,
      title: entity?.name ?? 'Entity Detail',
      subtitle: entity?.entity_type ?? entity?.type
        ? formatTypeLabel(entity?.entity_type ?? entity?.type)
        : 'Loading...',
      components: panelComponents,
      panels: ENTITY_DETAIL_PANELS,
      presets: ENTITY_DETAIL_PRESETS,
      buildPreset: buildEntityDetailPreset,
      defaultPreset: 'overview',
      backHref: '/entities',
    }),
    [entityId, entity],
  )

  if (isLoading) {
    return <WorkspaceLoadingFallback />
  }

  if (isError || !entity) {
    return (
      <div className="flex min-h-[400px] items-center justify-center bg-surface p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-900/30">
            <svg
              className="h-6 w-6 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"
              />
            </svg>
          </div>
          <p className="text-sm text-red-400">
            Entity not found or failed to load.
          </p>
          <div className="mt-3 flex justify-center gap-3">
            <button
              onClick={() => refetch()}
              className="rounded-lg border border-border bg-gray-800 px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
            >
              Retry
            </button>
            <button
              onClick={() => router.push('/entities')}
              className="rounded-lg border border-border bg-gray-800 px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
            >
              Back to Explorer
            </button>
          </div>
        </div>
      </div>
    )
  }

  return <DockviewWorkspace config={config} stats={<EntityHeaderStats />} guestPanels={guestPanels} />
}
