'use client'

import { useState } from 'react'
import { PanelShell, type PanelDataState } from '@/shared/components/PanelShell'
import { useTopSuspiciousAccounts } from '../hooks/useStats'
import type { SuspiciousAccount } from '../hooks/useStats'
import { TopSuspiciousAccounts } from '../TopSuspiciousAccounts'

const PAGE_SIZE = 15

interface TopSuspiciousData {
  accounts: SuspiciousAccount[]
  meta: { total: number; page: number; limit: number }
}

function useTopSuspiciousData(page: number): PanelDataState<TopSuspiciousData> {
  const { data, isLoading, isError, refetch } = useTopSuspiciousAccounts(page, PAGE_SIZE)
  return {
    data: !isLoading && data ? { accounts: data.data, meta: data.meta } : undefined,
    isLoading,
    isEmpty: !isLoading && (!data || data.data.length === 0),
    isError,
    error: undefined,
    retry: refetch,
  }
}

export function TopSuspiciousPanel() {
  const [page, setPage] = useState(1)
  const state = useTopSuspiciousData(page)
  return (
    <PanelShell state={state} emptyMessage="No suspicious accounts detected">
      {(data) => (
        <TopSuspiciousAccounts
          accounts={data.accounts}
          meta={data.meta}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      )}
    </PanelShell>
  )
}
