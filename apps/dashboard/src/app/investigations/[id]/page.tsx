'use client'

import { useMemo } from 'react'
import { useParams } from 'next/navigation'
import {
  DockviewWorkspace,
  PanelShell,
  type IDockviewPanelProps,
  type WorkspaceConfig,
} from '@/shared/components/DockviewWorkspace'
import {
  InvestigationDetailProvider,
  useInvestigationDetailContext,
} from '@/features/investigations/context/InvestigationDetailContext'
import { EvidenceBoardPanel } from '@/features/investigations/components/EvidenceBoardPanel'
import { InvestigationNotesPanel } from '@/features/investigations/components/InvestigationNotesPanel'
import { InvestigationTimelinePanel } from '@/features/investigations/components/InvestigationTimelinePanel'
import { InvestigationSummaryPanel } from '@/features/investigations/components/InvestigationSummaryPanel'
import { InvestigationActionsPanel } from '@/features/investigations/components/InvestigationActionsPanel'
import { InvestigationBanner } from '@/features/investigations/components/InvestigationBanner'
import {
  INVESTIGATION_DETAIL_PANELS,
  INVESTIGATION_DETAIL_PRESETS,
  buildInvestigationDetailPreset,
} from '@/features/investigations/investigation-detail.workspace'

// ---------------------------------------------------------------------------
// Panel components — each reads from InvestigationDetailContext
// ---------------------------------------------------------------------------

function EvidenceBoardPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <EvidenceBoardPanel />
    </PanelShell>
  )
}

function NotesPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationNotesPanel />
    </PanelShell>
  )
}

function TimelinePanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationTimelinePanel />
    </PanelShell>
  )
}

function SummaryPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationSummaryPanel />
    </PanelShell>
  )
}

function ActionsPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationActionsPanel />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Component map — stable reference
// ---------------------------------------------------------------------------

const COMPONENTS: Record<string, React.FC<IDockviewPanelProps>> = {
  'evidence-board': EvidenceBoardPanelWrapper,
  'investigation-notes': NotesPanelWrapper,
  'investigation-timeline': TimelinePanelWrapper,
  'investigation-summary': SummaryPanelWrapper,
  'investigation-actions': ActionsPanelWrapper,
}

// ---------------------------------------------------------------------------
// Inner workspace (needs context)
// ---------------------------------------------------------------------------

function InvestigationDetailWorkspace({ investigationId }: { investigationId: string }) {
  const { investigation } = useInvestigationDetailContext()

  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `investigation-detail:${investigationId}`,
      title: investigation?.name ?? 'Investigation',
      subtitle: investigation?.status,
      components: COMPONENTS,
      panels: INVESTIGATION_DETAIL_PANELS,
      presets: INVESTIGATION_DETAIL_PRESETS,
      buildPreset: buildInvestigationDetailPreset,
      defaultPreset: 'cyber',
      backHref: '/investigations',
      banner: <InvestigationBanner />,
      stats: (
        <>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] font-mono tabular-nums text-content-secondary">
            <svg className="h-3 w-3 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
            {investigation?.items.length ?? 0} items
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] font-mono tabular-nums text-content-secondary">
            <svg className="h-3 w-3 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
            </svg>
            {investigation?.notes.length ?? 0} notes
          </span>
        </>
      ),
    }),
    [investigationId, investigation],
  )

  return <DockviewWorkspace config={config} />
}

// ---------------------------------------------------------------------------
// Page — wraps everything in context provider
// ---------------------------------------------------------------------------

export default function InvestigationDetailPage() {
  const { id } = useParams<{ id: string }>()

  return (
    <InvestigationDetailProvider investigationId={id}>
      <InvestigationDetailWorkspace investigationId={id} />
    </InvestigationDetailProvider>
  )
}
