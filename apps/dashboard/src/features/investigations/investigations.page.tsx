'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useCallback, useState } from 'react';
import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { investigationPanelComponents } from './panels';
import {
  INVESTIGATIONS_LIST_PANELS,
  INVESTIGATIONS_LIST_PRESETS,
  INVESTIGATIONS_LIST_DEFAULT_PRESET,
  buildInvestigationsListPreset,
} from './investigations-list.workspace';
import { useInvestigationListFilters } from './context/investigation-list-filter-context';
import { NewInvestigationModal } from './components/new-investigation-modal';
import { useCreateInvestigation } from './hooks/use-investigations';

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function InvestigationStatsBadges() {
  const { allInvestigations, isLoading } = useInvestigationListFilters();

  if (isLoading) return null;

  const openCount = allInvestigations.filter((i) => i.status === 'open').length;

  return (
    <>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-content">
          {allInvestigations.length}
        </span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">total</span>
      </div>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-cyan-400">{openCount}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">open</span>
      </div>
    </>
  );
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
      <svg
        className="h-3 w-3"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
      </svg>
      New
    </button>
  );
}

// ---------------------------------------------------------------------------
// Page inner
// ---------------------------------------------------------------------------

export function InvestigationsPageInner() {
  const [showModal, setShowModal] = useState(false);
  const createMutation = useCreateInvestigation();

  const handleCreate = useCallback(
    (data: { name: string; description?: string; severity?: string; tags?: string[] }) => {
      createMutation.mutate(data, {
        onSuccess: () => setShowModal(false),
      });
    },
    [createMutation]
  );

  const config: WorkspaceConfig = {
    pageId: 'investigations',
    title: 'Investigations',
    subtitle: 'Build cases, collect evidence, and track analyst findings',
    components: investigationPanelComponents as any,
    panels: INVESTIGATIONS_LIST_PANELS,
    presets: INVESTIGATIONS_LIST_PRESETS,
    buildPreset: buildInvestigationsListPreset,
    defaultPreset: INVESTIGATIONS_LIST_DEFAULT_PRESET,
  };

  return (
    <>
      <DockviewWorkspace
        config={config}
        stats={<InvestigationStatsBadges />}
        actions={
          <InvestigationActionButtons
            onNewClick={() => {
              createMutation.reset();
              setShowModal(true);
            }}
          />
        }
      />
      {showModal && (
        <NewInvestigationModal
          onClose={() => setShowModal(false)}
          onCreate={handleCreate}
          isPending={createMutation.isPending}
          error={createMutation.error?.message ?? null}
        />
      )}
    </>
  );
}
