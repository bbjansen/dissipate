'use client';

import { PanelShell } from '@/shared/components/PanelShell';
import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { EntityFilterContext } from '../EntityFilterContext';
import { useEntityList } from '../hooks/useEntities';
import { EntityTable } from '../EntityTable';
import type { PanelDataState } from '@/shared/components/PanelShell';

function useEntityTableData(): PanelDataState<{
  entities: any[];
  page: number;
  totalPages: number;
  sort: string;
  order: 'asc' | 'desc';
  onSortChange: (f: string) => void;
  onPageChange: (p: number) => void;
  onResetSearch: () => void;
}> {
  const ctx = useOptionalContext(EntityFilterContext);
  const { data, isLoading, isError, refetch } = useEntityList(
    { page: 1, limit: 25 },
    { enabled: !ctx }
  );
  const entities = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  if (ctx) {
    return {
      data: !ctx.isLoading
        ? {
            entities: ctx.entities,
            page: ctx.page,
            totalPages: ctx.totalPages,
            sort: ctx.sort,
            order: ctx.order,
            onSortChange: ctx.handleSortChange,
            onPageChange: ctx.setPage,
            onResetSearch: () => ctx.setSearch(''),
          }
        : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.entities.length === 0,
      isError: ctx.isError,
      retry: ctx.refetch,
    };
  }

  return {
    data: !isLoading
      ? {
          entities,
          page: 1,
          totalPages,
          sort: 'mention_count',
          order: 'desc' as const,
          onSortChange: () => {},
          onPageChange: () => {},
          onResetSearch: () => {},
        }
      : undefined,
    isLoading,
    isEmpty: !isLoading && entities.length === 0,
    isError,
    retry: refetch,
  };
}

export function EntityTablePanel() {
  const state = useEntityTableData();

  return (
    <PanelShell state={state} emptyMessage="No entities found">
      {({ entities, page, totalPages, sort, order, onSortChange, onPageChange, onResetSearch }) => (
        <EntityTable
          entities={entities}
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
          sort={sort}
          order={order}
          onSortChange={onSortChange}
          onResetSearch={onResetSearch}
        />
      )}
    </PanelShell>
  );
}
