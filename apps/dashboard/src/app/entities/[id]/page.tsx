'use client'

import { useEffect, useState, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import type { IDockviewPanelProps, WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import {
  EntityDetailProvider,
  useEntityDetailContext,
} from '@/features/entities/EntityDetailContext'
import {
  ENTITY_DETAIL_PANELS,
  ENTITY_DETAIL_PRESETS,
  buildEntityDetailPreset,
} from '@/features/entities/entity-detail.workspace'
import { ENTITY_TYPE_COLORS } from '@/features/entities/EntityGraph'
import { EntityMentionChart } from '@/features/entities/EntityMentionChart'
import { EntityPlatformBreakdown } from '@/features/entities/EntityPlatformBreakdown'
import { EntityTagCloud } from '@/features/entities/EntityTagCloud'
import { EntitySentimentOverTime } from '@/features/entities/EntitySentimentOverTime'
import { EntityTypeDistribution } from '@/features/entities/EntityTypeDistribution'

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

const PLATFORM_COLORS: Record<string, string> = {
  twitter: '#1d9bf0',
  x: '#1d9bf0',
  facebook: '#1877f2',
  instagram: '#e4405f',
  reddit: '#ff4500',
  telegram: '#26a5e4',
  tiktok: '#ff0050',
  youtube: '#ff0000',
  mastodon: '#6364ff',
  threads: '#000000',
}

// ---------------------------------------------------------------------------
// Lazy-loaded co-occurrence graph (SSR-unsafe: sigma + graphology)
// ---------------------------------------------------------------------------

function LazyCoOccurrenceGraph() {
  const { entityId, entity, coOccurrences } = useEntityDetailContext()
  const [GraphComponent, setGraphComponent] = useState<
    typeof import('@/features/entities/EntityCoOccurrenceGraph').EntityCoOccurrenceGraph | null
  >(null)

  useEffect(() => {
    let cancelled = false
    import('@/features/entities/EntityCoOccurrenceGraph').then((mod) => {
      if (!cancelled) setGraphComponent(() => mod.EntityCoOccurrenceGraph)
    })
    return () => { cancelled = true }
  }, [])

  if (!GraphComponent) {
    return (
      <div className="flex h-full items-center justify-center">
        <svg className="h-8 w-8 animate-spin text-cyan-500/60" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    )
  }

  if (!entity || !coOccurrences || coOccurrences.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-content-muted">
        No co-occurrence data to visualize
      </div>
    )
  }

  return (
    <GraphComponent
      entityId={entityId}
      entityName={entity.name}
      entityType={entity.entity_type ?? entity.type ?? ''}
      coOccurrences={coOccurrences}
    />
  )
}

// ---------------------------------------------------------------------------
// Panel components
// ---------------------------------------------------------------------------

function EntityHeaderPanel() {
  const { entity, typeColor, isLoading } = useEntityDetailContext()

  if (isLoading || !entity) {
    return (
      <PanelShell>
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-8 animate-pulse rounded-lg bg-gray-800/40" />
          ))}
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl"
            style={{
              backgroundColor: typeColor + '20',
              borderColor: typeColor + '40',
              borderWidth: 1,
            }}
          >
            <svg
              className="h-6 w-6"
              style={{ color: typeColor }}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
              <line x1="12" y1="22" x2="12" y2="15.5" />
              <polyline points="22 8.5 12 15.5 2 8.5" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-bold text-content">{entity.name}</h1>
            <div className="mt-1 flex items-center gap-3">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  backgroundColor: typeColor + '25',
                  color: typeColor,
                }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: typeColor }}
                />
                {formatTypeLabel(entity.entity_type ?? entity.type)}
              </span>
              {entity.description && (
                <span className="text-xs text-content-muted">
                  {entity.description}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Stat chips */}
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 text-center">
            <span className="block font-mono tabular-nums text-sm font-bold text-accent">
              {entity.mention_count.toLocaleString()}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-content-muted">
              Mentions
            </span>
          </div>
          <div className="px-3 py-1.5 text-center">
            <span className="block text-xs font-medium text-content">
              {formatDate(entity.first_seen_at)}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-content-muted">
              First Seen
            </span>
          </div>
          <div className="px-3 py-1.5 text-center">
            <span className="block text-xs font-medium text-content">
              {formatDate(entity.last_seen_at)}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-content-muted">
              Last Seen
            </span>
          </div>
        </div>
      </div>

      {/* Aliases */}
      {entity.aliases && entity.aliases.length > 0 && (
        <div className="mt-4 border-t border-border/60 pt-3">
          <span className="text-[10px] font-medium uppercase tracking-widest text-content-muted">
            Aliases
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {entity.aliases.map((alias) => (
              <span
                key={alias}
                className="rounded-md bg-gray-800/80 px-2 py-0.5 font-mono text-xs text-content-secondary"
              >
                {alias}
              </span>
            ))}
          </div>
        </div>
      )}
    </PanelShell>
  )
}

function EntityCoOccurrencesPanel() {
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

function EntityGraphPanel() {
  return (
    <PanelShell className="!p-0">
      <LazyCoOccurrenceGraph />
    </PanelShell>
  )
}

function EntityMentionsPanel() {
  const { coOccurrences, coocLoading } = useEntityDetailContext()

  if (coocLoading) {
    return (
      <PanelShell>
        <div className="h-48 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    )
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No mention data available
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <EntityMentionChart coOccurrences={coOccurrences} />
    </PanelShell>
  )
}

function EntityTagsPanel() {
  const { coOccurrences, coocLoading } = useEntityDetailContext()

  if (coocLoading) {
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    )
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No tag data available
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <EntityTagCloud coOccurrences={coOccurrences} />
    </PanelShell>
  )
}

function EntityPlatformsPanel() {
  const { accounts, accountsLoading } = useEntityDetailContext()

  if (accountsLoading) {
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    )
  }

  if (!accounts || accounts.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No platform data available
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <EntityPlatformBreakdown accounts={accounts} />
    </PanelShell>
  )
}

function EntityAccountsPanel() {
  const { accounts, accountsLoading } = useEntityDetailContext()
  const router = useRouter()

  if (accountsLoading) {
    return (
      <PanelShell>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
        ))}
      </PanelShell>
    )
  }

  if (!accounts || accounts.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No associated accounts found
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell className="!p-0">
      <div className="max-h-full overflow-y-auto">
        <div className="divide-y divide-gray-800/40">
          {accounts.map((acct) => {
            const platformColor =
              PLATFORM_COLORS[acct.platform.toLowerCase()] ?? '#6b7280'
            return (
              <button
                key={acct.platform_author_id}
                onClick={() =>
                  router.push(
                    `/accounts/${encodeURIComponent(acct.platform_author_id)}`,
                  )
                }
                className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span
                  className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
                  style={{ backgroundColor: platformColor }}
                >
                  {acct.platform}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs text-accent">
                    {acct.pseudonym ?? acct.platform_author_id}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono tabular-nums text-xs font-semibold text-content">
                    {acct.mention_count.toLocaleString()}
                  </span>
                  <span className="block text-[10px] text-content-muted">
                    mentions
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

function EntitySentimentPanel() {
  const { entityId, isLoading } = useEntityDetailContext()

  if (isLoading) {
    return (
      <PanelShell>
        <div className="h-48 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <EntitySentimentOverTime entityId={entityId} />
    </PanelShell>
  )
}

function EntityTypeDistributionPanel() {
  const { coOccurrences, coocLoading } = useEntityDetailContext()

  if (coocLoading) {
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    )
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No co-occurrence data for type distribution
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <EntityTypeDistribution coOccurrences={coOccurrences} />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'entity-header': () => <EntityHeaderPanel />,
  'entity-cooccurrences': () => <EntityCoOccurrencesPanel />,
  'entity-graph': () => <EntityGraphPanel />,
  'entity-mentions': () => <EntityMentionsPanel />,
  'entity-tags': () => <EntityTagsPanel />,
  'entity-platforms': () => <EntityPlatformsPanel />,
  'entity-accounts': () => <EntityAccountsPanel />,
  'entity-sentiment': () => <EntitySentimentPanel />,
  'entity-type-distribution': () => <EntityTypeDistributionPanel />,
}

// ---------------------------------------------------------------------------
// Inner page — needs context to build workspace config
// ---------------------------------------------------------------------------

function EntityDetailInner() {
  const { entityId, entity, isLoading, isError, refetch } =
    useEntityDetailContext()
  const router = useRouter()
  const [Workspace, setWorkspace] = useState<
    typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null
  >(null)

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `entity-detail:${entityId}`,
      title: entity?.name ?? 'Entity Detail',
      subtitle: entity?.entity_type ?? entity?.type
        ? formatTypeLabel(entity.entity_type ?? entity.type)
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

  if (isLoading || !Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg
            className="h-5 w-5 animate-spin text-cyan-500"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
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

  return <Workspace config={config} />
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function EntityDetailPage() {
  const { id } = useParams<{ id: string }>()
  const decodedId = decodeURIComponent(id)

  return (
    <EntityDetailProvider entityId={decodedId}>
      <EntityDetailInner />
    </EntityDetailProvider>
  )
}
