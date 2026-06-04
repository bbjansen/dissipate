'use client';

import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { CampaignFilterContext } from '../campaign-filter-context';
import { useCampaignList } from '../campaign-list-view.hook';
import type { PanelDataState } from '@/shared/components/panel-shell';
import type { CampaignListItemDto } from '../campaign.types';

export interface CampaignBubblesPanelData {
  campaigns: CampaignListItemDto[];
}

export function useCampaignBubblesData(): PanelDataState<CampaignBubblesPanelData> {
  const ctx = useOptionalContext(CampaignFilterContext);
  const { campaigns, isLoading, isError } = useCampaignList({ enabled: !ctx });

  if (ctx) {
    return {
      data: !ctx.isLoading ? { campaigns: ctx.data } : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.data.length === 0,
      isError: ctx.isError,
      error: ctx.error,
      retry: ctx.retry,
    };
  }

  return {
    data: !isLoading ? { campaigns } : undefined,
    isLoading,
    isEmpty: !isLoading && campaigns.length === 0,
    isError,
    error: undefined,
    retry: () => window.location.reload(),
  };
}
