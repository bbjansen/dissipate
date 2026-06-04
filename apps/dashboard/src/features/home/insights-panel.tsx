/* eslint-disable max-lines, react-hooks/exhaustive-deps, react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignListItemDto } from '@/features/campaigns/campaign.types';
import { useTopSuspiciousAccounts, useOverviewStats } from './hooks/use-stats';

interface Insight {
  id: string;
  icon: string;
  iconColor: string;
  bgColor: string;
  label: string;
  value: string;
  detail: string;
  trend: 'up' | 'down' | 'neutral';
}

interface CampaignsListResponse {
  items: CampaignListItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

function useCampaignsForInsights() {
  return useQuery<CampaignsListResponse>({
    queryKey: ['campaigns', 'insights-all'],
    queryFn: () => apiClient<CampaignsListResponse>('/v1/campaigns'),
    staleTime: 60_000,
  });
}

function formatLabel(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function TrendArrow({ trend }: { trend: 'up' | 'down' | 'neutral' }) {
  if (trend === 'neutral') {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-secondary text-content-muted">
        <svg
          className="h-3 w-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" />
        </svg>
      </span>
    );
  }
  if (trend === 'up') {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500/15 text-red-400">
        <svg
          className="h-3 w-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25"
          />
        </svg>
      </span>
    );
  }
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
      <svg
        className="h-3 w-3"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M4.5 4.5l15 15m0 0V8.25m0 11.25H8.25"
        />
      </svg>
    </span>
  );
}

export function InsightsPanel() {
  const { data: campaignsData, isLoading: loadingCampaigns } = useCampaignsForInsights();
  const { data: topAccountsResult, isLoading: loadingAccounts } = useTopSuspiciousAccounts();
  const topAccounts = topAccountsResult?.items ?? [];
  const { data: stats, isLoading: loadingStats } = useOverviewStats();

  const isLoading = loadingCampaigns || loadingAccounts || loadingStats;

  const insights = useMemo<Insight[]>(() => {
    if (!campaignsData || !stats) return [];

    const campaigns = campaignsData.items;
    const now = Date.now();
    const h24 = 24 * 60 * 60 * 1000;
    const weekMs = 7 * 24 * 60 * 60 * 1000;

    // Campaigns detected in last 24h
    const recent24h = campaigns.filter((c) => {
      const created = new Date(c.first_activity_at).getTime();
      return now - created < h24;
    });

    // Top coordination type this week
    const weekCampaigns = campaigns.filter((c) => {
      const created = new Date(c.first_activity_at).getTime();
      return now - created < weekMs;
    });
    const typeCounts: Record<string, number> = {};
    for (const c of weekCampaigns) {
      for (const t of c.coordination_types ?? []) {
        typeCounts[t] = (typeCounts[t] ?? 0) + 1;
      }
    }
    const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
    const topTypeName = topType ? formatLabel(topType[0]) : 'None';
    const topTypeCount = topType ? topType[1] : 0;

    // Platform with most activity (by observation count)
    const platformObs: Record<string, number> = {};
    for (const c of campaigns) {
      for (const p of c.platforms) {
        platformObs[p] = (platformObs[p] ?? 0) + (c.observation_count ?? 0);
      }
    }
    const topPlatform = Object.entries(platformObs).sort((a, b) => b[1] - a[1])[0];
    const topPlatformName = topPlatform
      ? topPlatform[0].charAt(0).toUpperCase() + topPlatform[0].slice(1)
      : 'None';
    const topPlatformObs = topPlatform ? topPlatform[1] : 0;

    // Highest-scoring campaign
    const highestCampaign = [...campaigns].sort(
      (a, b) => b.coordination_score - a.coordination_score
    )[0];

    // Accounts scored above 0.7 automation
    const highAutoAccounts =
      topAccounts?.filter((a) => (a.automation_score ?? 0) > 0.7).length ?? 0;

    const result: Insight[] = [
      {
        id: 'recent-campaigns',
        icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
        iconColor: 'text-red-400',
        bgColor: 'bg-red-500/10',
        label: 'Recent Campaigns (24h)',
        value: String(recent24h.length),
        detail:
          recent24h.length === 0
            ? 'No new campaigns'
            : `${recent24h.length} campaign${recent24h.length !== 1 ? 's' : ''} detected`,
        trend: recent24h.length > 0 ? 'up' : 'neutral',
      },
      {
        id: 'top-coordination-type',
        icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
        iconColor: 'text-violet-400',
        bgColor: 'bg-violet-500/10',
        label: 'Top Coordination Type (week)',
        value: topTypeName,
        detail:
          topTypeCount > 0
            ? `${topTypeCount} campaign${topTypeCount !== 1 ? 's' : ''} this week`
            : 'No coordination data',
        trend: topTypeCount > 2 ? 'up' : 'neutral',
      },
      {
        id: 'top-platform',
        icon: 'M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418',
        iconColor: 'text-cyan-400',
        bgColor: 'bg-cyan-500/10',
        label: 'Most Active Platform',
        value: topPlatformName,
        detail: `${topPlatformObs.toLocaleString()} observations`,
        trend: topPlatformObs > 1000 ? 'up' : 'neutral',
      },
      {
        id: 'highest-campaign',
        icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.25-8.25-3.286z',
        iconColor: 'text-amber-400',
        bgColor: 'bg-amber-500/10',
        label: 'Highest-Scoring Campaign',
        value: highestCampaign ? `${Math.round(highestCampaign.coordination_score * 100)}%` : '--',
        detail: highestCampaign ? (highestCampaign.name ?? highestCampaign.slug) : 'No campaigns',
        trend: highestCampaign && highestCampaign.coordination_score >= 0.7 ? 'up' : 'neutral',
      },
      {
        id: 'high-automation-accounts',
        icon: 'M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5',
        iconColor: 'text-orange-400',
        bgColor: 'bg-orange-500/10',
        label: 'High Automation Accounts',
        value: String(highAutoAccounts),
        detail:
          highAutoAccounts > 0 ? `${highAutoAccounts} scored above 0.7` : 'None above threshold',
        trend: highAutoAccounts > 3 ? 'up' : highAutoAccounts > 0 ? 'neutral' : 'down',
      },
    ];

    return result;
  }, [campaignsData, topAccounts, stats]);

  return (
    <section aria-label="Automated insights">
      {isLoading ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-lg bg-surface-secondary/50"
              style={{ animationDelay: `${i * 100}ms` }}
            />
          ))}
        </div>
      ) : insights.length === 0 ? (
        <div className="flex h-24 items-center justify-center text-xs text-content-muted">
          No insight data available
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {(() => {
            const numericValues = insights.map((ins) => {
              const n = parseFloat(ins.value.replace(/[^0-9.]/g, ''));
              return isNaN(n) ? 0 : n;
            });
            const maxVal = Math.max(...numericValues, 1);
            return insights.map((insight, idx) => {
              const barFraction = numericValues[idx] / maxVal;
              return (
                <div
                  key={insight.id}
                  className="group relative flex flex-col gap-2 rounded-lg bg-white/[0.02] p-3 transition-all hover:bg-white/[0.04]"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-lg ${insight.bgColor}`}
                    >
                      <svg
                        className={`h-3.5 w-3.5 ${insight.iconColor}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.5}
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d={insight.icon} />
                      </svg>
                    </div>
                    <TrendArrow trend={insight.trend} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="block font-mono text-lg font-bold text-content leading-tight">
                        {insight.value}
                      </span>
                      <div
                        className="h-[3px] rounded-full transition-all duration-700 ease-out"
                        style={{
                          width: `${Math.round(barFraction * 60)}px`,
                          maxWidth: '60px',
                          backgroundColor:
                            insight.iconColor === 'text-red-400'
                              ? '#ef4444'
                              : insight.iconColor === 'text-violet-400'
                                ? '#8b5cf6'
                                : insight.iconColor === 'text-cyan-400'
                                  ? '#06b6d4'
                                  : insight.iconColor === 'text-amber-400'
                                    ? '#f59e0b'
                                    : insight.iconColor === 'text-orange-400'
                                      ? '#f97316'
                                      : '#6b7280',
                        }}
                      />
                    </div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-content-muted mt-0.5">
                      {insight.label}
                    </span>
                  </div>
                  <span className="text-[10px] text-content-muted leading-tight">
                    {insight.detail}
                  </span>
                </div>
              );
            });
          })()}
        </div>
      )}
    </section>
  );
}
