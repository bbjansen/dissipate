'use client'

import { PanelShell } from '@/shared/components/PanelShell'
import { useOptionalContext } from '@/shared/hooks/useOptionalContext'
import { AccountFilterContext } from '../AccountFilterContext'
import { useAccountList } from '../hooks/useAccounts'
import { ScoreHeatmap } from '../ScoreHeatmap'
import type { PanelDataState } from '@/shared/components/PanelShell'

function useHeatmapData(): PanelDataState<{ accounts: any[] }> {
  const ctx = useOptionalContext(AccountFilterContext)

  if (ctx) {
    return {
      data: !ctx.isLoading ? { accounts: ctx.accounts } : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.accounts.length === 0,
      isError: ctx.isError,
      retry: ctx.refetch,
    }
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { data, isLoading, isError, refetch } = useAccountList({ page: 1, limit: 100 })
  const accounts = data?.data ?? []

  return {
    data: !isLoading ? { accounts } : undefined,
    isLoading,
    isEmpty: !isLoading && accounts.length === 0,
    isError,
    retry: refetch,
  }
}

export function ScoreHeatmapPanel() {
  const state = useHeatmapData()

  return (
    <PanelShell state={state} emptyMessage="No data for heatmap">
      {({ accounts }) => <ScoreHeatmap accounts={accounts} />}
    </PanelShell>
  )
}
