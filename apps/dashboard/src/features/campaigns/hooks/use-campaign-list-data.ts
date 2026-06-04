'use client';

import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { CampaignFilterContext } from '../campaign-filter-context';
import { useCampaignList } from '../campaign-list-view.hook';
import type { PanelDataState } from '@/shared/components/panel-shell';
import type { CampaignListItemDto } from '../campaign.types';

export interface CampaignListPanelData {
  campaigns: CampaignListItemDto[];
  page: number;
  totalPages: number;
  sort: string;
  order: 'asc' | 'desc';
  onSortChange: (field: string) => void;
  onPageChange: (page: number) => void;
}

export function useCampaignListData(): PanelDataState<CampaignListPanelData> {
  const ctx = useOptionalContext(CampaignFilterContext);
  const { campaigns, isLoading, isError } = useCampaignList({ enabled: !ctx });

  // Dedicated page — use coordinated filter state
  if (ctx) {
    return {
      data:
        ctx.data.length > 0 || !ctx.isLoading
          ? {
              campaigns: ctx.data,
              page: ctx.page,
              totalPages: ctx.totalPages,
              sort: ctx.sort,
              order: ctx.order,
              onSortChange: ctx.handleSortChange,
              onPageChange: ctx.setPage,
            }
          : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.data.length === 0,
      isError: ctx.isError,
      error: ctx.error,
      retry: ctx.retry,
    };
  }

  // Workspace fallback — use existing hook with defaults
  return {
    data: !isLoading
      ? {
          campaigns,
          page: 1,
          totalPages: 1,
          sort: 'coordination_score',
          order: 'desc' as const,
          onSortChange: () => {},
          onPageChange: () => {},
        }
      : undefined,
    isLoading,
    isEmpty: !isLoading && campaigns.length === 0,
    isError,
    error: undefined,
    retry: () => window.location.reload(),
  };
}
