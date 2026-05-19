'use client'

import { PanelShell } from '@/shared/components/PanelShell'
import { useOptionalContext } from '@/shared/hooks/useOptionalContext'
import { AccountFilterContext } from '../AccountFilterContext'
import { useAccountList } from '../hooks/useAccounts'
import { AccountScatterPlot } from '../AccountScatterPlot'
import type { PanelDataState } from '@/shared/components/PanelShell'

function useScatterData(): PanelDataState<{ accounts: any[] }> {
  const ctx = useOptionalContext(AccountFilterContext)

  if (ctx) {
    const loading = ctx.isLoading || ctx.scatterLoading
    return {
      data: !loading ? { accounts: ctx.scatterAccounts } : undefined,
      isLoading: loading,
      isEmpty: !loading && ctx.scatterAccounts.length === 0,
      isError: ctx.isError,
      retry: ctx.refetch,
    }
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { data, isLoading, isError, refetch } = useAccountList({ page: 1, limit: 100, sort: 'coordination_score', order: 'desc' })
  const accounts = data?.data ?? []

  return {
    data: !isLoading ? { accounts } : undefined,
    isLoading,
    isEmpty: !isLoading && accounts.length === 0,
    isError,
    retry: refetch,
  }
}

export function AccountScatterPlotPanel() {
  const state = useScatterData()

  return (
    <PanelShell state={state} emptyMessage="No data for scatter plot">
      {({ accounts }) => <AccountScatterPlot accounts={accounts} />}
    </PanelShell>
  )
}
