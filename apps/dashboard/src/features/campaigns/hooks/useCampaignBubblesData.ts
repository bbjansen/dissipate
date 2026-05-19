'use client'

import { useOptionalContext } from '@/shared/hooks/useOptionalContext'
import { CampaignFilterContext } from '../CampaignFilterContext'
import { useCampaignList } from '../CampaignListView.hook'
import type { PanelDataState } from '@/shared/components/PanelShell'
import type { CampaignListItemDto } from '../campaign.types'

export interface CampaignBubblesPanelData {
  campaigns: CampaignListItemDto[]
}

export function useCampaignBubblesData(): PanelDataState<CampaignBubblesPanelData> {
  const ctx = useOptionalContext(CampaignFilterContext)

  if (ctx) {
    return {
      data: !ctx.isLoading ? { campaigns: ctx.data } : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.data.length === 0,
      isError: ctx.isError,
      error: ctx.error,
      retry: ctx.retry,
    }
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { campaigns, isLoading, isError } = useCampaignList()
  return {
    data: !isLoading ? { campaigns } : undefined,
    isLoading,
    isEmpty: !isLoading && campaigns.length === 0,
    isError,
    error: undefined,
    retry: () => window.location.reload(),
  }
}
