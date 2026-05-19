'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { AuthGate } from '@/shared/components/AuthGate'
import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  INVESTIGATIONS_LIST_PANELS,
  INVESTIGATIONS_LIST_PRESETS,
  buildInvestigationsListPreset,
} from '@/features/investigations/investigations-list.workspace'
import {
  InvestigationListFilterProvider,
  useInvestigationListFilters,
} from '@/features/investigations/context/InvestigationListFilterContext'
import { InvestigationListPanel } from '@/features/investigations/components/InvestigationListPanel'
import { InvestigationFiltersPanel } from '@/features/investigations/components/InvestigationFiltersPanel'
import { InvestigationStatsPanel } from '@/features/investigations/components/InvestigationStatsPanel'
import { NewInvestigationModal } from '@/features/investigations/components/NewInvestigationModal'
import { useCreateInvestigation } from '@/features/investigations/hooks/useInvestigations'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'investigation-list': () => <InvestigationListPanel />,
  'investigation-filters': () => <InvestigationFiltersPanel />,
  'investigation-stats': () => <InvestigationStatsPanel />,
}

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function InvestigationStatsBadges() {
  const { allInvestigations, isLoading } = useInvestigationListFilters()

  if (isLoading) return null

  const openCount = allInvestigations.filter((i) => i.status === 'open').length

  return (
    <>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-content">{allInvestigations.length}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">total</span>
      </div>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-cyan-400">{openCount}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">open</span>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Header action buttons
// ---------------------------------------------------------------------------

function InvestigationActionButtons({ onNewClick }: { onNewClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onNewClick}
      className="flex items-center gap-1 rounded border border-border bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
    >
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
      </svg>
      New
    </button>
  )
}

// ---------------------------------------------------------------------------
// Inner page (needs Suspense boundary for useSearchParams)
// ---------------------------------------------------------------------------

function InvestigationsPageInner() {
  const [Workspace, setWorkspace] = useState<typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null>(null)
  const [showModal, setShowModal] = useState(false)
  const createMutation = useCreateInvestigation()

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  const handleCreate = useCallback(
    (data: { name: string; description?: string; severity?: string; tags?: string[] }) => {
      createMutation.mutate(data, {
        onSuccess: () => setShowModal(false),
      })
    },
    [createMutation],
  )

  if (!Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  const investigationsConfig: WorkspaceConfig = {
    pageId: 'investigations',
    title: 'Investigations',
    subtitle: 'Build cases, collect evidence, and track analyst findings',
    components: panelComponents,
    panels: INVESTIGATIONS_LIST_PANELS,
    presets: INVESTIGATIONS_LIST_PRESETS,
    buildPreset: buildInvestigationsListPreset,
    defaultPreset: 'case-manager',
    stats: <InvestigationStatsBadges />,
    actions: <InvestigationActionButtons onNewClick={() => setShowModal(true)} />,
  }

  return (
    <>
      <Workspace config={investigationsConfig} />
      {showModal && (
        <NewInvestigationModal
          onClose={() => setShowModal(false)}
          onCreate={handleCreate}
          isPending={createMutation.isPending}
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function InvestigationsPage() {
  return (
    <AuthGate feature="Investigations" preview="Build custom cases, track evidence, and collaborate on threat analysis">
      <Suspense fallback={<div className="p-6"><LoadingSkeleton count={4} className="h-20" /></div>}>
        <InvestigationListFilterProvider>
          <InvestigationsPageInner />
        </InvestigationListFilterProvider>
      </Suspense>
    </AuthGate>
  )
}
