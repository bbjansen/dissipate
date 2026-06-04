'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { PanelShell } from '@/shared/components/panel-shell';
import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { AccountFilterContext } from '../account-filter-context';
import { useAccountList } from '../hooks/use-accounts';
import { ScoreHeatmap } from '../score-heatmap';
import type { PanelDataState } from '@/shared/components/panel-shell';

function useHeatmapData(): PanelDataState<{ accounts: any[] }> {
  const ctx = useOptionalContext(AccountFilterContext);
  const { data, isLoading, isError, refetch } = useAccountList(
    { page: 1, limit: 100 },
    { enabled: !ctx }
  );

  if (ctx) {
    return {
      data: !ctx.isLoading ? { accounts: ctx.accounts } : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.accounts.length === 0,
      isError: ctx.isError,
      retry: ctx.refetch,
    };
  }

  const accounts = data?.items ?? [];

  return {
    data: !isLoading ? { accounts } : undefined,
    isLoading,
    isEmpty: !isLoading && accounts.length === 0,
    isError,
    retry: refetch,
  };
}

export function ScoreHeatmapPanel() {
  const state = useHeatmapData();

  return (
    <PanelShell state={state} emptyMessage="No data for heatmap">
      {({ accounts }) => <ScoreHeatmap accounts={accounts} />}
    </PanelShell>
  );
}
