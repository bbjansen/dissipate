'use client';

import { PanelShell } from '@/shared/components/PanelShell';
import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { AccountFilterContext } from '../AccountFilterContext';
import { useAccountList } from '../hooks/useAccounts';
import { AccountTable } from '../AccountTable';
import type { PanelDataState } from '@/shared/components/PanelShell';

function useAccountTableData(): PanelDataState<{
  accounts: any[];
  page: number;
  totalPages: number;
  sort: string;
  order: 'asc' | 'desc';
  onSortChange: (f: string) => void;
  onPageChange: (p: number) => void;
}> {
  const ctx = useOptionalContext(AccountFilterContext);
  const { data, isLoading, isError, refetch } = useAccountList(
    { page: 1, limit: 25, sort: 'last_seen_at', order: 'desc' },
    { enabled: !ctx }
  );

  if (ctx) {
    return {
      data: !ctx.isLoading
        ? {
            accounts: ctx.accounts,
            page: ctx.page,
            totalPages: ctx.totalPages,
            sort: ctx.sort,
            order: ctx.order,
            onSortChange: ctx.handleSortChange,
            onPageChange: ctx.setPage,
          }
        : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.accounts.length === 0,
      isError: ctx.isError,
      retry: ctx.refetch,
    };
  }

  const accounts = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  return {
    data: !isLoading
      ? {
          accounts,
          page: 1,
          totalPages,
          sort: 'last_seen_at',
          order: 'desc' as const,
          onSortChange: () => {},
          onPageChange: () => {},
        }
      : undefined,
    isLoading,
    isEmpty: !isLoading && accounts.length === 0,
    isError,
    retry: refetch,
  };
}

export function AccountTablePanel() {
  const state = useAccountTableData();

  return (
    <PanelShell state={state} emptyMessage="No accounts found">
      {({ accounts, page, totalPages, sort, order, onSortChange, onPageChange }) => (
        <AccountTable
          accounts={accounts}
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
          sort={sort}
          order={order}
          onSortChange={onSortChange}
        />
      )}
    </PanelShell>
  );
}
