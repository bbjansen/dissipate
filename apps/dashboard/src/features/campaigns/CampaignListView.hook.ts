import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignListItemDto } from './campaign.types';

export interface CampaignsListResponse {
  items: CampaignListItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Standalone campaign list hook used as a fallback when panels render
 * outside of a CampaignFilterContext (e.g. embedded in other workspaces).
 *
 * Fetches all campaigns and applies a default sort by coordination_score desc.
 * For full filter/sort/pagination support, use CampaignFilterContext instead.
 */
export function useCampaignList(options?: { enabled?: boolean }) {
  const query = useQuery<CampaignsListResponse>({
    queryKey: ['campaigns'],
    queryFn: () => apiClient<CampaignsListResponse>('/v1/campaigns'),
    staleTime: 30_000,
    enabled: options?.enabled,
  });

  const sorted = [...(query.data?.items ?? [])].sort(
    (a, b) => b.coordination_score - a.coordination_score
  );

  return { ...query, campaigns: sorted };
}
