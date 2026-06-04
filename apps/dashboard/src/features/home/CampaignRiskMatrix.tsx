/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignListItemDto } from '@/features/campaigns/campaign.types';

type ScaleBucket = 'Micro' | 'Small' | 'Large';
type SophisticationBucket = 'Low' | 'Medium' | 'High';

interface CellData {
  scale: ScaleBucket;
  sophistication: SophisticationBucket;
  count: number;
  campaignIds: string[];
}

const SCALE_BUCKETS: ScaleBucket[] = ['Micro', 'Small', 'Large'];
const SOPHISTICATION_BUCKETS: SophisticationBucket[] = ['High', 'Medium', 'Low'];

function getScaleBucket(accountCount: number): ScaleBucket {
  if (accountCount > 50) return 'Large';
  if (accountCount >= 10) return 'Small';
  return 'Micro';
}

function getSophisticationBucket(campaign: CampaignListItemDto): SophisticationBucket {
  const platformCount = campaign.platforms.length;
  const coordTypeCount = campaign.coordination_types?.length ?? 0;
  const totalSignals = platformCount + coordTypeCount;

  if (platformCount >= 3 && coordTypeCount >= 2) return 'High';
  if (totalSignals >= 3) return 'Medium';
  return 'Low';
}

function getCellColor(count: number, maxCount: number): string {
  if (count === 0) return 'bg-surface-secondary/30';
  const intensity = Math.min(1, count / Math.max(maxCount, 1));
  if (intensity > 0.7) return 'bg-red-500/40';
  if (intensity > 0.4) return 'bg-amber-500/30';
  if (intensity > 0.15) return 'bg-cyan-500/20';
  return 'bg-cyan-500/10';
}

function buildFilterUrl(scale: ScaleBucket, sophistication: SophisticationBucket): string {
  const params = new URLSearchParams();

  // Map scale to account count ranges for filter
  switch (scale) {
    case 'Micro':
      params.set('max_accounts', '9');
      break;
    case 'Small':
      params.set('min_accounts', '10');
      params.set('max_accounts', '50');
      break;
    case 'Large':
      params.set('min_accounts', '51');
      break;
  }

  // Map sophistication to minimum platform count
  switch (sophistication) {
    case 'High':
      params.set('min_platforms', '3');
      break;
    case 'Medium':
      params.set('min_platforms', '2');
      break;
    case 'Low':
      break;
  }

  return `/campaigns?${params.toString()}`;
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

function useCampaignsForMatrix() {
  return useQuery<CampaignsListResponse>({
    queryKey: ['campaigns', 'risk-matrix'],
    queryFn: () => apiClient<CampaignsListResponse>('/v1/campaigns'),
    staleTime: 60_000,
  });
}

export function CampaignRiskMatrix() {
  const { data: campaignsData, isLoading } = useCampaignsForMatrix();
  const router = useRouter();

  const { grid, maxCount } = useMemo(() => {
    const cells: CellData[][] = SOPHISTICATION_BUCKETS.map((soph) =>
      SCALE_BUCKETS.map((scale) => ({
        scale,
        sophistication: soph,
        count: 0,
        campaignIds: [],
      }))
    );

    let max = 0;
    for (const c of campaignsData?.items ?? []) {
      const scaleBucket = getScaleBucket(c.account_count ?? 0);
      const sophBucket = getSophisticationBucket(c);

      const row = SOPHISTICATION_BUCKETS.indexOf(sophBucket);
      const col = SCALE_BUCKETS.indexOf(scaleBucket);

      cells[row][col].count++;
      cells[row][col].campaignIds.push(c.campaign_id);
      if (cells[row][col].count > max) max = cells[row][col].count;
    }

    return { grid: cells, maxCount: max };
  }, [campaignsData]);

  const totalCampaigns = campaignsData?.total ?? 0;

  return (
    <section aria-label="Campaign risk matrix">
      <div className="mb-2 text-right">
        <span className="rounded-full bg-surface-secondary px-2 py-0.5 text-[10px] font-mono tabular-nums text-content-muted">
          {totalCampaigns} campaign{totalCampaigns !== 1 ? 's' : ''}
        </span>
      </div>

      {isLoading ? (
        <div className="h-52 animate-pulse rounded-lg bg-surface-secondary/50" />
      ) : (
        <div className="flex gap-2">
          {/* Y-axis label */}
          <div className="flex flex-col items-center justify-center">
            <span className="text-[10px] font-medium uppercase tracking-widest text-content-muted [writing-mode:vertical-lr] rotate-180">
              Sophistication
            </span>
          </div>

          <div className="flex-1">
            {/* Grid */}
            <div className="grid grid-rows-3 gap-1.5">
              {grid.map((row, rowIdx) => (
                <div
                  key={SOPHISTICATION_BUCKETS[rowIdx]}
                  className="grid grid-cols-[60px_1fr_1fr_1fr] gap-1.5 items-center"
                >
                  {/* Row label */}
                  <span className="text-right text-[10px] font-medium text-content-muted pr-1">
                    {SOPHISTICATION_BUCKETS[rowIdx]}
                  </span>

                  {/* Cells */}
                  {row.map((cell) => (
                    <button
                      key={`${cell.sophistication}-${cell.scale}`}
                      onClick={() => {
                        if (cell.count > 0) {
                          router.push(buildFilterUrl(cell.scale, cell.sophistication));
                        }
                      }}
                      disabled={cell.count === 0}
                      className={`group relative flex h-14 items-center justify-center rounded-lg transition-all ${getCellColor(cell.count, maxCount)} ${
                        cell.count > 0 ? 'cursor-pointer hover:bg-white/[0.04]' : 'cursor-default'
                      }`}
                      title={
                        cell.count > 0
                          ? `${cell.count} campaign${cell.count !== 1 ? 's' : ''}: ${cell.sophistication} sophistication, ${cell.scale} scale`
                          : `No campaigns: ${cell.sophistication} sophistication, ${cell.scale} scale`
                      }
                    >
                      <span
                        className={`font-mono text-lg font-bold tabular-nums ${
                          cell.count > 0 ? 'text-content' : 'text-content-muted'
                        }`}
                      >
                        {cell.count}
                      </span>
                      {cell.count > 0 && (
                        <span className="absolute bottom-1 right-1.5 hidden text-[9px] text-content-muted group-hover:block">
                          View
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ))}
            </div>

            {/* X-axis labels */}
            <div className="mt-1.5 grid grid-cols-[60px_1fr_1fr_1fr] gap-1.5">
              <span />
              {SCALE_BUCKETS.map((s) => (
                <span key={s} className="text-center text-[10px] font-medium text-content-muted">
                  {s}
                </span>
              ))}
            </div>

            {/* X-axis title */}
            <p className="mt-1 text-center text-[10px] font-medium uppercase tracking-widest text-content-muted">
              Scale
            </p>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-3 flex items-center justify-end gap-3 text-[10px] text-content-muted">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-cyan-500/10" /> Low
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-cyan-500/20" /> Moderate
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-amber-500/30" /> Elevated
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-red-500/40" /> Critical
        </span>
      </div>
    </section>
  );
}
