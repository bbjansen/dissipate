'use client';

import { useMemo } from 'react';
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignsListResponse } from './campaign-list-view.hook';

const COORD_LABELS: Record<string, string> = {
  co_timing: 'Timing',
  co_hashtag: 'Hashtag',
  co_url: 'URL',
  co_retweet: 'Retweet',
  semantic_similarity: 'Semantic',
  co_posts_text: 'Text',
};

export function CampaignCoordinationRadar() {
  const { data, isLoading, isError } = useQuery<CampaignsListResponse>({
    queryKey: ['campaigns-coordination-radar'],
    queryFn: () => apiClient<CampaignsListResponse>('/v1/campaigns'),
    staleTime: 30_000,
  });

  const radarData = useMemo(() => {
    const counts: Record<string, number> = {};

    for (const campaign of data?.items ?? []) {
      for (const coordType of campaign.coordination_types ?? []) {
        counts[coordType] = (counts[coordType] ?? 0) + 1;
      }
    }

    return Object.entries(COORD_LABELS).map(([key, label]) => ({
      type: label,
      count: counts[key] ?? 0,
    }));
  }, [data]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Loading coordination data...
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-content">Unable to load coordination data</p>
        <p className="mt-1 text-xs text-content-secondary">
          There was a problem fetching campaign data.
        </p>
      </div>
    );
  }

  if ((data?.items ?? []).length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-xs font-medium text-content-secondary">No campaign data available</p>
        <p className="mt-1 text-xs text-content-muted">
          The radar will populate when campaigns are detected.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center p-2">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
          <PolarGrid stroke="#374151" strokeDasharray="3 3" />
          <PolarAngleAxis dataKey="type" tick={{ fontSize: 10, fill: '#6b7280' }} />
          <Radar
            name="Campaigns"
            dataKey="count"
            stroke="#06b6d4"
            strokeWidth={2}
            fill="#06b6d4"
            fillOpacity={0.3}
            dot={{ r: 3, fill: '#06b6d4', stroke: '#0e1117', strokeWidth: 2 }}
            animationBegin={100}
            animationDuration={1000}
            animationEasing="ease-out"
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
