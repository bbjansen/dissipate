'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { PanelShell } from '@/shared/components/panel-shell';
import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { EntityFilterContext } from '../entity-filter-context';
import { useEntityGraph } from '../hooks/use-entities';
import type { PanelDataState } from '@/shared/components/panel-shell';

import { EntityGraphInner } from '../entity-graph';

function useEntityGraphData(): PanelDataState<{ graphData: any }> {
  const ctx = useOptionalContext(EntityFilterContext);
  const { data: graphData, isLoading, isError } = useEntityGraph({ limit: 100 }, { enabled: !ctx });

  if (ctx) {
    return {
      data: !ctx.graphLoading && ctx.graphData ? { graphData: ctx.graphData } : undefined,
      isLoading: ctx.graphLoading,
      isEmpty: !ctx.graphLoading && !ctx.graphData,
      isError: false,
      retry: ctx.refetch,
    };
  }

  return {
    data: !isLoading && graphData ? { graphData } : undefined,
    isLoading,
    isEmpty: !isLoading && !graphData,
    isError,
  };
}

export function EntityGraphPanel() {
  const state = useEntityGraphData();

  return (
    <PanelShell state={state} className="!p-0" emptyMessage="No graph data available">
      {({ graphData }) => <EntityGraphInner data={graphData} />}
    </PanelShell>
  );
}
