import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import type { CampaignListItemDto } from './campaign.types'

/**
 * Standalone campaign list hook used as a fallback when panels render
 * outside of a CampaignFilterContext (e.g. embedded in other workspaces).
 *
 * Fetches all campaigns and applies a default sort by coordination_score desc.
 * For full filter/sort/pagination support, use CampaignFilterContext instead.
 */
export function useCampaignList(options?: { enabled?: boolean }) {
  const query = useQuery<CampaignListItemDto[]>({
    queryKey: ['campaigns'],
    queryFn: async () => {
      const res = await apiClient<{ items: CampaignListItemDto[] }>('/v1/campaigns')
      return res.items
    },
    staleTime: 30_000,
    enabled: options?.enabled,
  })

  const sorted = [...(query.data ?? [])].sort(
    (a, b) => b.coordination_score - a.coordination_score,
  )

  return { ...query, campaigns: sorted }
}
