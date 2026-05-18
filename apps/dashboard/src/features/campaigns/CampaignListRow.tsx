'use client'

import { useRouter } from 'next/navigation'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { CampaignScoreTrend } from './CampaignScoreTrend'
import type { CampaignListItemDto } from './campaign.types'
import {
  getThreatLevel,
  THREAT_BORDER_CLASSES,
  THREAT_TEXT_CLASSES,
  THREAT_BG_CLASSES,
  PLATFORM_ICONS,
  getPlatformBadge,
  formatRelativeTime,
} from './campaign.types'

interface Props {
  campaign: CampaignListItemDto
  selected?: boolean
  onToggleSelect?: (id: string) => void
  bookmarked?: boolean
  onToggleBookmark?: (id: string) => void
}

export function CampaignListRow({ campaign, selected, onToggleSelect, bookmarked, onToggleBookmark }: Props) {
  const router = useRouter()
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`
  const threatLevel = getThreatLevel(campaign.coordination_score)
  const scorePct = Math.round(campaign.coordination_score * 100)
  const borderClass = THREAT_BORDER_CLASSES[threatLevel]
  const scoreTextClass = THREAT_TEXT_CLASSES[threatLevel]

  const trendScores = [
    campaign.confidence_structural,
    campaign.confidence_temporal,
    campaign.confidence_content,
    campaign.confidence_behavioral,
  ].filter((v): v is number => v != null)

  return (
    <div className={`group flex w-full items-center gap-2 rounded-lg border-l-4 bg-gray-900/80 px-4 py-3.5 text-left transition-all hover:bg-gray-800/90 hover:shadow-lg hover:shadow-black/20 ${borderClass}`}>
      {/* Selection checkbox */}
      {onToggleSelect && (
        <input
          type="checkbox"
          aria-label={`Select ${displayName}`}
          checked={selected ?? false}
          onChange={e => {
            e.stopPropagation()
            onToggleSelect(campaign.campaign_id)
          }}
          className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-600 bg-gray-800 text-cyan-500 accent-cyan-500 focus:ring-cyan-500/50 focus:ring-offset-0"
        />
      )}

      {/* Main clickable area */}
      <button
        aria-label={displayName}
        onClick={() => router.push(`/campaigns/${campaign.campaign_id}`)}
        className="flex-1 min-w-0 text-left focus:outline-none focus:ring-2 focus:ring-cyan-500/50 rounded-md"
      >
      {/* Top row: name, status badge, score */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Bookmark indicator */}
          {bookmarked && (
            <svg className="h-4 w-4 shrink-0 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
            </svg>
          )}
          <h3 className="truncate font-semibold text-white group-hover:text-cyan-50">
            {displayName}
          </h3>
          <StatusBadge status={campaign.status} />
        </div>

        {/* Coordination score */}
        <div className="flex items-center gap-2.5 shrink-0">
          <CampaignScoreTrend scores={trendScores} />
          <div className={`flex items-baseline gap-0.5 rounded-md px-2.5 py-1 ${
            threatLevel === 'high'
              ? 'bg-red-500/15'
              : threatLevel === 'medium'
              ? 'bg-amber-500/15'
              : 'bg-green-500/15'
          }`}>
            <span className={`text-xl font-extrabold tabular-nums ${scoreTextClass}`}>
              {scorePct}
            </span>
            <span className={`text-xs font-medium ${scoreTextClass} opacity-70`}>%</span>
          </div>
          {/* Mini bar */}
          <div className="h-2 w-20 overflow-hidden rounded-full bg-gray-700">
            <div
              className={`h-full rounded-full transition-all ${THREAT_BG_CLASSES[threatLevel]}`}
              style={{ width: `${scorePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom row: platform badges, stats, timestamp */}
      <div className="mt-2 flex items-center gap-3 text-xs">
        {/* Platform badges */}
        <div className="flex items-center gap-1">
          {campaign.platforms.length > 0 ? (
            campaign.platforms.map(platform => {
              const badge = getPlatformBadge(platform)
              return (
                <span
                  key={platform}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badge.bg} ${badge.text}`}
                  title={platform}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                  {PLATFORM_ICONS[platform.toLowerCase()] ?? platform.slice(0, 2).toUpperCase()}
                </span>
              )
            })
          ) : (
            <span className="text-gray-600">No platform</span>
          )}
        </div>

        <span className="text-gray-700">|</span>

        {/* Account count */}
        <span className="flex items-center gap-1 text-gray-400">
          <svg className="h-3.5 w-3.5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-1.06M18.75 6.75a3 3 0 11-6 0 3 3 0 016 0zm-2.25 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12 12.75a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span className="font-medium tabular-nums">{(campaign.account_count ?? 0).toLocaleString()}</span>
          <span className="text-gray-600">accounts</span>
        </span>

        {/* Edge count */}
        <span className="flex items-center gap-1 text-gray-400">
          <svg className="h-3.5 w-3.5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
          </svg>
          <span className="font-medium tabular-nums">{(campaign.edge_count ?? 0).toLocaleString()}</span>
          <span className="text-gray-600">edges</span>
        </span>

        {/* Coordination types (first 2) */}
        {campaign.coordination_types.length > 0 && (
          <>
            <span className="text-gray-700">|</span>
            <div className="flex items-center gap-1">
              {campaign.coordination_types.slice(0, 2).map(t => (
                <span
                  key={t}
                  className="rounded-md bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-500/70 ring-1 ring-cyan-500/15"
                >
                  {t.replace(/_/g, ' ')}
                </span>
              ))}
              {campaign.coordination_types.length > 2 && (
                <span className="text-gray-600 text-[10px]">
                  +{campaign.coordination_types.length - 2}
                </span>
              )}
            </div>
          </>
        )}

        {/* Spacer and relative timestamp */}
        <span className="ml-auto text-gray-500" title={campaign.last_activity_at}>
          {formatRelativeTime(campaign.last_activity_at)}
        </span>
      </div>
      </button>

      {/* Bookmark toggle button */}
      {onToggleBookmark && (
        <button
          aria-label={bookmarked ? `Unbookmark ${displayName}` : `Bookmark ${displayName}`}
          onClick={e => {
            e.stopPropagation()
            onToggleBookmark(campaign.campaign_id)
          }}
          className="shrink-0 rounded-md p-1.5 text-gray-600 transition-colors hover:bg-gray-800 hover:text-amber-400"
        >
          {bookmarked ? (
            <svg className="h-4 w-4 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
            </svg>
          ) : (
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
            </svg>
          )}
        </button>
      )}
    </div>
  )
}
