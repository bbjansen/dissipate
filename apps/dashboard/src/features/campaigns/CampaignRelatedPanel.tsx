'use client'

import Link from 'next/link'
import { StatusBadge } from '@/shared/components/StatusBadge'
import type { RelatedCampaignDto } from './campaign.types'
import {
  getThreatLevel,
  THREAT_COLORS,
  THREAT_TEXT_CLASSES,
} from './campaign.types'

interface Props {
  campaigns: RelatedCampaignDto[]
  isLoading: boolean
  /** Narratives/hashtags of the current campaign, for highlighting shared items */
  currentNarratives?: string[] | null
  currentHashtags?: string[] | null
  /** Current campaign ID for the compare feature */
  currentCampaignId?: string
}

export function CampaignRelatedPanel({
  campaigns,
  isLoading,
  currentNarratives,
  currentHashtags,
  currentCampaignId,
}: Props) {
  if (isLoading) {
    return (
      <section
        aria-label="Related campaigns"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
      >
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Related Campaigns
        </h3>
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-md bg-gray-800/50"
            />
          ))}
        </div>
      </section>
    )
  }

  if (!campaigns || campaigns.length === 0) {
    return (
      <section
        aria-label="Related campaigns"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
      >
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Related Campaigns
        </h3>
        <div className="flex h-32 flex-col items-center justify-center text-center">
          <svg
            className="mb-2 h-8 w-8 text-gray-700"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.86-3.06a4.5 4.5 0 00-6.364-6.364L4.5 8.25a4.5 4.5 0 006.364 6.364l4.5-4.5z"
            />
          </svg>
          <p className="text-sm text-gray-500">No related campaigns found</p>
          <p className="mt-1 text-xs text-gray-600">
            Related campaigns are identified by narrative similarity
          </p>
        </div>
      </section>
    )
  }

  const currentNarrativeSet = new Set(
    (currentNarratives ?? []).map(n => n.toLowerCase()),
  )
  const currentHashtagSet = new Set(
    (currentHashtags ?? []).map(h => h.toLowerCase()),
  )

  return (
    <section
      aria-label="Related campaigns"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Related Campaigns
        </h3>
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-gray-400">
          {campaigns.length} found
        </span>
      </div>

      <div className="space-y-3">
        {campaigns.map(related => {
          const displayName =
            related.name ?? `Campaign ${related.slug}`
          const threatLevel = getThreatLevel(related.coordination_score)
          const simPct = Math.round(related.similarity_score * 100)

          const sharedNarratives = (related.primary_narratives ?? []).filter(n =>
            currentNarrativeSet.has(n.toLowerCase()),
          )
          const sharedHashtags = (related.primary_hashtags ?? []).filter(h =>
            currentHashtagSet.has(h.toLowerCase()),
          )

          return (
            <Link
              key={related.campaign_id}
              href={`/campaigns/${related.campaign_id}`}
              className="block rounded-md bg-gray-800/40 p-3 transition-colors hover:bg-gray-800/70"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate text-sm font-medium text-white">
                    {displayName}
                  </span>
                  <StatusBadge status={related.status} />
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: THREAT_COLORS[threatLevel],
                      }}
                    />
                    <span
                      className={`text-xs font-bold tabular-nums ${THREAT_TEXT_CLASSES[threatLevel]}`}
                    >
                      {Math.round(related.coordination_score * 100)}%
                    </span>
                  </div>
                  <span className="rounded bg-gray-700 px-1.5 py-0.5 text-[10px] font-medium text-gray-300">
                    {simPct}% match
                  </span>
                  {currentCampaignId && (
                    <Link
                      href={`/campaigns/compare?a=${currentCampaignId}&b=${related.campaign_id}`}
                      onClick={e => e.stopPropagation()}
                      className="rounded bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-400 ring-1 ring-cyan-500/20 hover:bg-cyan-500/20 transition-colors"
                    >
                      Compare
                    </Link>
                  )}
                </div>
              </div>

              {/* Shared narratives and hashtags */}
              {(sharedNarratives.length > 0 || sharedHashtags.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {sharedNarratives.map((n, i) => (
                    <span
                      key={`n-${i}`}
                      className="rounded-md bg-emerald-900/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 ring-1 ring-emerald-800/30"
                    >
                      {n}
                    </span>
                  ))}
                  {sharedHashtags.map((h, i) => (
                    <span
                      key={`h-${i}`}
                      className="rounded-md bg-blue-900/30 px-1.5 py-0.5 text-[10px] font-medium text-blue-300 ring-1 ring-blue-800/40"
                    >
                      #{h}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
