'use client';

import { useState } from 'react';
import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { useTopSuspiciousAccounts, type AccountsListResponse } from '../hooks/use-stats';
import { TopSuspiciousAccounts } from '../top-suspicious-accounts';

const PAGE_SIZE = 15;

function useTopSuspiciousData(page: number): PanelDataState<AccountsListResponse> {
  const { data, isLoading, isError, refetch } = useTopSuspiciousAccounts(page, PAGE_SIZE);
  return {
    data: !isLoading && data ? data : undefined,
    isLoading,
    isEmpty: !isLoading && (!data || data.items.length === 0),
    isError,
    error: undefined,
    retry: refetch,
  };
}

export function TopSuspiciousPanel() {
  const [page, setPage] = useState(1);
  const state = useTopSuspiciousData(page);
  return (
    <PanelShell state={state} emptyMessage="No suspicious accounts detected">
      {(data) => (
        <TopSuspiciousAccounts
          accounts={data.items}
          total={data.total}
          limit={data.limit}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      )}
    </PanelShell>
  );
}
