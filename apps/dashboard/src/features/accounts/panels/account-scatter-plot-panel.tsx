'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { PanelShell } from '@/shared/components/panel-shell';
import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { AccountFilterContext } from '../account-filter-context';
import { useAccountList } from '../hooks/use-accounts';
import { AccountScatterPlot } from '../account-scatter-plot';
import type { PanelDataState } from '@/shared/components/panel-shell';

function useScatterData(): PanelDataState<{ accounts: any[] }> {
  const ctx = useOptionalContext(AccountFilterContext);
  const { data, isLoading, isError, refetch } = useAccountList(
    { page: 1, limit: 100, sort: 'coordination_score', order: 'desc' },
    { enabled: !ctx }
  );

  if (ctx) {
    const loading = ctx.isLoading || ctx.scatterLoading;
    return {
      data: !loading ? { accounts: ctx.scatterAccounts } : undefined,
      isLoading: loading,
      isEmpty: !loading && ctx.scatterAccounts.length === 0,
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

export function AccountScatterPlotPanel() {
  const state = useScatterData();

  return (
    <PanelShell state={state} emptyMessage="No data for scatter plot">
      {({ accounts }) => <AccountScatterPlot accounts={accounts} />}
    </PanelShell>
  );
}
