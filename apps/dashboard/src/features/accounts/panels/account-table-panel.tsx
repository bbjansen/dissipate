'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { PanelShell } from '@/shared/components/panel-shell';
import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { AccountFilterContext } from '../account-filter-context';
import { useAccountList } from '../hooks/use-accounts';
import { AccountTable } from '../account-table';
import type { PanelDataState } from '@/shared/components/panel-shell';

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
