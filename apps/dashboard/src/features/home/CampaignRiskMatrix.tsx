'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import type { CampaignListItemDto } from '@/features/campaigns/campaign.types'

type ScaleBucket = 'Micro' | 'Small' | 'Large'
type SophisticationBucket = 'Low' | 'Medium' | 'High'

interface CellData {
  scale: ScaleBucket
  sophistication: SophisticationBucket
  count: number
  campaignIds: string[]
}

const SCALE_BUCKETS: ScaleBucket[] = ['Micro', 'Small', 'Large']
const SOPHISTICATION_BUCKETS: SophisticationBucket[] = ['High', 'Medium', 'Low']

function getScaleBucket(accountCount: number): ScaleBucket {
  if (accountCount > 50) return 'Large'
  if (accountCount >= 10) return 'Small'
  return 'Micro'
}

function getSophisticationBucket(campaign: CampaignListItemDto): SophisticationBucket {
  const platformCount = campaign.platforms.length
  const coordTypeCount = campaign.coordination_types?.length ?? 0
  const totalSignals = platformCount + coordTypeCount

  if (platformCount >= 3 && coordTypeCount >= 2) return 'High'
  if (totalSignals >= 3) return 'Medium'
  return 'Low'
}

function getCellColor(count: number, maxCount: number): string {
  if (count === 0) return 'bg-gray-800/30'
  const intensity = Math.min(1, count / Math.max(maxCount, 1))
  if (intensity > 0.7) return 'bg-red-500/40'
  if (intensity > 0.4) return 'bg-amber-500/30'
  if (intensity > 0.15) return 'bg-cyan-500/20'
  return 'bg-cyan-500/10'
}

function getCellBorder(count: number, maxCount: number): string {
  if (count === 0) return 'border-gray-800/40'
  const intensity = Math.min(1, count / Math.max(maxCount, 1))
  if (intensity > 0.7) return 'border-red-500/30'
  if (intensity > 0.4) return 'border-amber-500/25'
  return 'border-cyan-500/20'
}

function buildFilterUrl(scale: ScaleBucket, sophistication: SophisticationBucket): string {
  const params = new URLSearchParams()

  // Map scale to account count ranges for filter
  switch (scale) {
    case 'Micro': params.set('max_accounts', '9'); break
    case 'Small': params.set('min_accounts', '10'); params.set('max_accounts', '50'); break
    case 'Large': params.set('min_accounts', '51'); break
  }

  // Map sophistication to minimum platform count
  switch (sophistication) {
    case 'High': params.set('min_platforms', '3'); break
    case 'Medium': params.set('min_platforms', '2'); break
    case 'Low': break
  }

  return `/campaigns?${params.toString()}`
}

function useCampaignsForMatrix() {
  return useQuery<CampaignListItemDto[]>({
    queryKey: ['campaigns', 'risk-matrix'],
    queryFn: async () => {
      const res = await apiClient<{ items: CampaignListItemDto[] }>('/v1/campaigns')
      return res.items
    },
    staleTime: 60_000,
  })
}

export function CampaignRiskMatrix() {
  const { data: campaigns, isLoading } = useCampaignsForMatrix()
  const router = useRouter()

  const { grid, maxCount } = useMemo(() => {
    const cells: CellData[][] = SOPHISTICATION_BUCKETS.map(soph =>
      SCALE_BUCKETS.map(scale => ({
        scale,
        sophistication: soph,
        count: 0,
        campaignIds: [],
      })),
    )

    let max = 0
    for (const c of campaigns ?? []) {
      const scaleBucket = getScaleBucket(c.account_count ?? 0)
      const sophBucket = getSophisticationBucket(c)

      const row = SOPHISTICATION_BUCKETS.indexOf(sophBucket)
      const col = SCALE_BUCKETS.indexOf(scaleBucket)

      cells[row][col].count++
      cells[row][col].campaignIds.push(c.campaign_id)
      if (cells[row][col].count > max) max = cells[row][col].count
    }

    return { grid: cells, maxCount: max }
  }, [campaigns])

  const totalCampaigns = campaigns?.length ?? 0

  return (
    <section aria-label="Campaign risk matrix" className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-red-500/15">
            <svg
              className="h-3.5 w-3.5 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Campaign Risk Matrix
            </h2>
            <p className="text-[10px] font-mono text-gray-600">
              Sophistication vs Scale distribution
            </p>
          </div>
        </div>
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium tabular-nums text-gray-400">
          {totalCampaigns} campaign{totalCampaigns !== 1 ? 's' : ''}
        </span>
      </div>

      {isLoading ? (
        <div className="h-52 animate-pulse rounded-lg bg-gray-800/50" />
      ) : (
        <div className="flex gap-2">
          {/* Y-axis label */}
          <div className="flex flex-col items-center justify-center">
            <span className="text-[10px] font-medium uppercase tracking-widest text-gray-600 [writing-mode:vertical-lr] rotate-180">
              Sophistication
            </span>
          </div>

          <div className="flex-1">
            {/* Grid */}
            <div className="grid grid-rows-3 gap-1.5">
              {grid.map((row, rowIdx) => (
                <div key={SOPHISTICATION_BUCKETS[rowIdx]} className="grid grid-cols-[60px_1fr_1fr_1fr] gap-1.5 items-center">
                  {/* Row label */}
                  <span className="text-right text-[10px] font-medium text-gray-500 pr-1">
                    {SOPHISTICATION_BUCKETS[rowIdx]}
                  </span>

                  {/* Cells */}
                  {row.map((cell) => (
                    <button
                      key={`${cell.sophistication}-${cell.scale}`}
                      onClick={() => {
                        if (cell.count > 0) {
                          router.push(buildFilterUrl(cell.scale, cell.sophistication) as any)
                        }
                      }}
                      disabled={cell.count === 0}
                      className={`group relative flex h-14 items-center justify-center rounded-lg border transition-all ${getCellColor(cell.count, maxCount)} ${getCellBorder(cell.count, maxCount)} ${
                        cell.count > 0
                          ? 'cursor-pointer hover:ring-1 hover:ring-gray-600'
                          : 'cursor-default'
                      }`}
                      title={
                        cell.count > 0
                          ? `${cell.count} campaign${cell.count !== 1 ? 's' : ''}: ${cell.sophistication} sophistication, ${cell.scale} scale`
                          : `No campaigns: ${cell.sophistication} sophistication, ${cell.scale} scale`
                      }
                    >
                      <span
                        className={`font-mono text-lg font-bold tabular-nums ${
                          cell.count > 0 ? 'text-white' : 'text-gray-700'
                        }`}
                      >
                        {cell.count}
                      </span>
                      {cell.count > 0 && (
                        <span className="absolute bottom-1 right-1.5 hidden text-[9px] text-gray-500 group-hover:block">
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
              {SCALE_BUCKETS.map(s => (
                <span key={s} className="text-center text-[10px] font-medium text-gray-500">
                  {s}
                </span>
              ))}
            </div>

            {/* X-axis title */}
            <p className="mt-1 text-center text-[10px] font-medium uppercase tracking-widest text-gray-600">
              Scale
            </p>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-3 flex items-center justify-end gap-3 text-[10px] text-gray-600">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-cyan-500/10 ring-1 ring-cyan-500/20" /> Low
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-cyan-500/20 ring-1 ring-cyan-500/20" /> Moderate
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-amber-500/30 ring-1 ring-amber-500/25" /> Elevated
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-red-500/40 ring-1 ring-red-500/30" /> Critical
        </span>
      </div>
    </section>
  )
}
