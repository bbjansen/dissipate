'use client';

import {
  createClientFilterContext,
  type PaginatedResponse,
} from '@/shared/workspace/create-filter-context';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignListItemDto, CampaignState } from './campaign.types';

// ---------------------------------------------------------------------------
// Filter shape
// ---------------------------------------------------------------------------

export interface CampaignFilters {
  status: CampaignState | 'all';
  platform: string;
  platforms: string[];
  coordination_score_min: number;
  coordination_score_max: number;
  confidence_min: number;
  confidence_max: number;
  date_from: string;
  date_to: string;
  coordination_types: string[];
}

// ---------------------------------------------------------------------------
// Factory instantiation (client-side filtering — API returns all campaigns)
// ---------------------------------------------------------------------------

const { Context, Provider, useFilters } = createClientFilterContext<
  CampaignFilters,
  CampaignListItemDto
>({
  queryKey: 'campaigns',
  defaultFilters: {
    status: 'all',
    platform: 'all',
    platforms: [],
    coordination_score_min: 0,
    coordination_score_max: 1,
    confidence_min: 0,
    confidence_max: 1,
    date_from: '',
    date_to: '',
    coordination_types: [],
  },
  defaultSort: 'coordination_score',
  defaultOrder: 'desc',
  pageSize: 200, // effectively no pagination — show all
  fetcher: () => apiClient<PaginatedResponse<CampaignListItemDto>>('/v1/campaigns'),
  filterFn: (campaign, filters) => {
    // Status filter
    if (filters.status !== 'all' && campaign.status !== filters.status) return false;

    // Single platform filter (backward compat)
    if (filters.platform !== 'all' && !campaign.platforms.includes(filters.platform)) return false;

    // Multi-platform filter
    if (filters.platforms.length > 0) {
      if (!campaign.platforms.some((p) => filters.platforms.includes(p))) return false;
    }

    // Coordination score range
    if (campaign.coordination_score < filters.coordination_score_min) return false;
    if (campaign.coordination_score > filters.coordination_score_max) return false;

    // Confidence range
    if (filters.confidence_min > 0 || filters.confidence_max < 1) {
      const avgConfidence = [
        campaign.confidence_structural,
        campaign.confidence_temporal,
        campaign.confidence_content,
        campaign.confidence_behavioral,
      ].filter((v): v is number => v != null);
      const avg =
        avgConfidence.length > 0
          ? avgConfidence.reduce((s, v) => s + v, 0) / avgConfidence.length
          : 0;
      if (avg < filters.confidence_min || avg > filters.confidence_max) return false;
    }

    // Date range
    if (filters.date_from) {
      const from = new Date(filters.date_from).getTime();
      if (new Date(campaign.last_activity_at).getTime() < from) return false;
    }
    if (filters.date_to) {
      const to = new Date(filters.date_to).getTime() + 86400000;
      if (new Date(campaign.first_activity_at).getTime() > to) return false;
    }

    // Coordination type filter
    if (filters.coordination_types.length > 0) {
      if (!campaign.coordination_types?.some((t) => filters.coordination_types.includes(t)))
        return false;
    }

    return true;
  },
  // eslint-disable-next-line max-params -- factory contract requires (a, b, sort, order) callback shape
  sortFn: (a, b, sort, order) => {
    const dir = order === 'asc' ? 1 : -1;
    const va = (a as unknown as Record<string, unknown>)[sort];
    const vb = (b as unknown as Record<string, unknown>)[sort];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return (
      ((va as number | string) > (vb as number | string)
        ? 1
        : (va as number | string) < (vb as number | string)
          ? -1
          : 0) * dir
    );
  },
});

export const CampaignFilterContext = Context;
export const CampaignFilterProvider = Provider;
export const useCampaignFilters = useFilters;
