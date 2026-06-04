import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignDto, RelatedCampaignDto } from './campaign.types';
import type { GraphDto } from '@/features/network/network.util';

interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

export function useCampaignDetail(id: string) {
  const [timeWindowFilter, setTimeWindowFilter] = useState<{ from: string; to: string } | null>(
    null
  );

  const query = useQuery<CampaignDto>({
    queryKey: ['campaign', id],
    queryFn: () => apiClient<CampaignDto>(`/v1/campaigns/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });

  const timeline = useQuery<TimelinePoint[]>({
    queryKey: ['campaign', id, 'timeline'],
    queryFn: () => apiClient<TimelinePoint[]>(`/v1/campaigns/${id}/timeline`),
    staleTime: 60_000,
    enabled: Boolean(id),
  });

  const graph = useQuery<GraphDto>({
    queryKey: ['campaign', id, 'graph'],
    queryFn: () => apiClient<GraphDto>(`/v1/campaigns/${id}/graph`),
    staleTime: 60_000,
    enabled: Boolean(id),
  });

  const related = useQuery<RelatedCampaignDto[]>({
    queryKey: ['campaign', id, 'related'],
    queryFn: () => apiClient<RelatedCampaignDto[]>(`/v1/campaigns/${id}/related`),
    staleTime: 60_000,
    enabled: Boolean(id),
  });

  return {
    ...query,
    campaign: query.data ?? null,
    timelineData: timeline.data ?? [],
    graphData: graph.data ?? { nodes: [], edges: [] },
    relatedCampaigns: related.data ?? [],
    isLoadingRelated: related.isLoading,
    timeWindowFilter,
    setTimeWindowFilter,
  };
}
