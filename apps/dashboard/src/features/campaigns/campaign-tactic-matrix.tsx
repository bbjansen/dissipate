/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignsListResponse } from './campaign-list-view.hook';

const COORDINATION_TYPES = [
  'co_timing',
  'co_hashtag',
  'co_url',
  'co_retweet',
  'semantic_similarity',
  'co_posts_text',
] as const;

const COORD_LABELS: Record<string, string> = {
  co_timing: 'Timing',
  co_hashtag: 'Hashtag',
  co_url: 'URL',
  co_retweet: 'Retweet',
  semantic_similarity: 'Semantic',
  co_posts_text: 'Text',
};

const PLATFORMS = [
  'x_twitter',
  'telegram',
  'reddit',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'bluesky',
  'mastodon',
  'threads',
] as const;

const PLATFORM_LABELS: Record<string, string> = {
  x_twitter: 'X (Twitter)',
  telegram: 'Telegram',
  reddit: 'Reddit',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  bluesky: 'Bluesky',
  mastodon: 'Mastodon',
  threads: 'Threads',
};

function cellColor(count: number, max: number): string {
  if (count === 0 || max === 0) return 'bg-gray-800/30';
  const ratio = count / max;
  if (ratio <= 0.25) return 'bg-cyan-500/20';
  if (ratio <= 0.5) return 'bg-cyan-500/35';
  if (ratio <= 0.75) return 'bg-amber-500/30';
  return 'bg-red-500/40';
}

function cellTextColor(count: number, max: number): string {
  if (count === 0 || max === 0) return 'text-content-muted';
  const ratio = count / max;
  if (ratio <= 0.25) return 'text-accent/80';
  if (ratio <= 0.5) return 'text-cyan-300';
  if (ratio <= 0.75) return 'text-amber-300';
  return 'text-red-300';
}

export function CampaignTacticMatrix() {
  const router = useRouter();

  const { data, isLoading, isError } = useQuery<CampaignsListResponse>({
    queryKey: ['campaigns-tactic-matrix'],
    queryFn: () => apiClient<CampaignsListResponse>('/v1/campaigns'),
    staleTime: 30_000,
  });

  const { matrix, activePlatforms, activeCoordTypes, maxCount } = useMemo(() => {
    const grid: Record<string, Record<string, number>> = {};
    const platformCounts: Record<string, number> = {};
    const coordCounts: Record<string, number> = {};
    let peak = 0;

    for (const platform of PLATFORMS) {
      grid[platform] = {};
      for (const coord of COORDINATION_TYPES) {
        grid[platform][coord] = 0;
      }
    }

    for (const campaign of data?.items ?? []) {
      const types = campaign.coordination_types ?? [];
      const platforms = campaign.platforms ?? [];

      for (const platform of platforms) {
        const key = platform.toLowerCase();
        if (!grid[key]) continue;
        for (const coord of types) {
          if (!(coord in grid[key])) continue;
          grid[key][coord]++;
          platformCounts[key] = (platformCounts[key] ?? 0) + 1;
          coordCounts[coord] = (coordCounts[coord] ?? 0) + 1;
          if (grid[key][coord] > peak) peak = grid[key][coord];
        }
      }
    }

    const filteredPlatforms = PLATFORMS.filter((p) => (platformCounts[p] ?? 0) > 0);
    const filteredCoords = COORDINATION_TYPES.filter((c) => (coordCounts[c] ?? 0) > 0);

    return {
      matrix: grid,
      activePlatforms: filteredPlatforms.length > 0 ? filteredPlatforms : [...PLATFORMS],
      activeCoordTypes: filteredCoords.length > 0 ? filteredCoords : [...COORDINATION_TYPES],
      maxCount: peak,
    };
  }, [data]);

  const handleCellClick = (platform: string, coordType: string) => {
    const count = matrix[platform]?.[coordType] ?? 0;
    if (count === 0) return;
    const params = new URLSearchParams();
    params.set('coordination_type', coordType);
    params.set('platform', platform);
    router.push(`/campaigns?${params.toString()}`);
  };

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
          Loading tactic matrix...
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-content">Unable to load matrix data</p>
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
          The matrix will populate when campaigns are detected.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 p-2">
      <div className="flex-1 overflow-auto">
        <div
          className="grid gap-px"
          style={{
            gridTemplateColumns: `minmax(80px, auto) repeat(${activeCoordTypes.length}, minmax(48px, 1fr))`,
          }}
        >
          {/* Header row: empty corner + coordination type labels */}
          <div />
          {activeCoordTypes.map((coord) => (
            <div key={coord} className="flex items-end justify-center pb-1 text-center">
              <span className="font-mono text-[10px] leading-tight text-content-muted">
                {COORD_LABELS[coord] ?? coord}
              </span>
            </div>
          ))}

          {/* Data rows: platform label + cells */}
          {activePlatforms.map((platform) => (
            <>
              <div key={`label-${platform}`} className="flex items-center pr-2">
                <span className="truncate font-mono text-[10px] text-content-muted">
                  {PLATFORM_LABELS[platform] ?? platform}
                </span>
              </div>
              {activeCoordTypes.map((coord) => {
                const count = matrix[platform]?.[coord] ?? 0;
                return (
                  <button
                    key={`${platform}-${coord}`}
                    type="button"
                    onClick={() => handleCellClick(platform, coord)}
                    disabled={count === 0}
                    className={`flex items-center justify-center rounded-sm p-1.5 transition-all ${cellColor(count, maxCount)} ${count > 0 ? 'cursor-pointer hover:ring-1 hover:ring-cyan-400/50' : 'cursor-default'}`}
                    title={
                      count > 0
                        ? `${PLATFORM_LABELS[platform] ?? platform} + ${COORD_LABELS[coord] ?? coord}: ${count} campaign${count !== 1 ? 's' : ''}`
                        : undefined
                    }
                  >
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${cellTextColor(count, maxCount)}`}
                    >
                      {count > 0 ? count : ''}
                    </span>
                  </button>
                );
              })}
            </>
          ))}
        </div>
      </div>

      {/* Compact legend */}
      <div className="flex items-center gap-3 border-t border-border pt-2">
        <span className="text-[9px] uppercase tracking-wider text-content-muted">Intensity</span>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-5 rounded-sm bg-gray-800/30" />
          <span className="text-[9px] text-content-muted">0</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-5 rounded-sm bg-cyan-500/20" />
          <span className="text-[9px] text-content-muted">Low</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-5 rounded-sm bg-amber-500/30" />
          <span className="text-[9px] text-content-muted">Med</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-5 rounded-sm bg-red-500/40" />
          <span className="text-[9px] text-content-muted">High</span>
        </div>
      </div>
    </div>
  );
}
