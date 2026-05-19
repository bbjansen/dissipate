'use client'

import { useEffect, useRef } from 'react'
import clsx from 'clsx'
import { useActivityFeed } from '@/features/home/hooks/useStats'
import type { ActivityFeedItem } from '@/features/home/hooks/useStats'

const CATEGORY_CONFIG: Record<string, { border: string; badge: string; icon: string }> = {
  social_unrest:      { border: 'border-l-red-500',    badge: 'bg-red-500/15 text-red-400 ring-red-500/20',       icon: 'fire' },
  election_integrity: { border: 'border-l-orange-500',  badge: 'bg-orange-500/15 text-orange-400 ring-orange-500/20', icon: 'ballot' },
  health:             { border: 'border-l-blue-500',    badge: 'bg-blue-500/15 text-blue-400 ring-blue-500/20',     icon: 'health' },
  economic:           { border: 'border-l-yellow-500',  badge: 'bg-yellow-500/15 text-yellow-400 ring-yellow-500/20', icon: 'chart' },
  military:           { border: 'border-l-emerald-500', badge: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/20', icon: 'shield' },
  immigration:        { border: 'border-l-violet-500',  badge: 'bg-violet-500/15 text-violet-400 ring-violet-500/20', icon: 'globe' },
  other:              { border: 'border-l-gray-600',    badge: 'bg-gray-700/40 text-gray-400 ring-gray-600/20',     icon: 'dot' },
}

const DEFAULT_CATEGORY = { border: 'border-l-gray-600', badge: 'bg-gray-700/40 text-gray-400 ring-gray-600/20', icon: 'dot' }

const THREAT_BADGE: Record<string, string> = {
  actionable: 'bg-red-500/20 text-red-300 ring-red-500/30',
  explicit:   'bg-red-500/15 text-red-400 ring-red-500/20',
  veiled:     'bg-orange-500/15 text-orange-400 ring-orange-500/20',
  implicit:   'bg-amber-500/15 text-amber-400 ring-amber-500/20',
  none:       '',
}

const EMOTION_ICON: Record<string, string> = {
  anger: 'text-red-400', outrage: 'text-red-300', fear: 'text-amber-400',
  hope: 'text-emerald-400', pride: 'text-blue-400', neutral: 'text-gray-500',
}

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

function label(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function FeedCard({ item }: { item: ActivityFeedItem }) {
  const cat = CATEGORY_CONFIG[item.narrative_category] ?? DEFAULT_CATEGORY
  const tactics = (item.manipulation_tactics ?? []).filter(t => t !== 'none')
  const claims = item.key_claims ?? []
  const subcult = (item.subculture_indicators ?? []).filter(s => s !== 'none')
  const geoArr = item.geographic_signals ?? []
  const geoFiltered = geoArr.filter((s: string) => s !== 'unknown')
  const geo = geoFiltered.length > 0 ? geoFiltered.join(', ') : null
  const emotion = item.emotional_valence ?? 'neutral'
  const emotionCls = EMOTION_ICON[emotion] ?? 'text-gray-500'
  const threatCls = item.threat_level ? THREAT_BADGE[item.threat_level] : ''
  const age = item.author_age_range && item.author_age_range !== 'unknown' ? item.author_age_range : null
  const gender = item.author_gender_signals && item.author_gender_signals !== 'unknown' ? item.author_gender_signals : null

  const isInteresting = item.narrative_category !== 'other' || tactics.length > 0

  return (
    <div className={clsx(
      'group rounded-lg border-l-[3px] bg-gray-800/30 px-3 py-2.5 transition-all hover:bg-gray-800/60',
      cat.border,
      isInteresting && 'ring-1 ring-white/5'
    )}>
      {/* Row 1: Category + Threat + Actor + Emotion + Time */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className={clsx('inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 uppercase tracking-wide', cat.badge)}>
          {label(item.narrative_category)}
        </span>

        {item.threat_level && threatCls && (
          <span className={clsx('inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 uppercase', threatCls)}>
            {item.threat_level}
          </span>
        )}

        {item.threat_actor_type && item.threat_actor_type !== 'none' && (
          <span className="inline-flex items-center rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-400 ring-1 ring-purple-500/20">
            {label(item.threat_actor_type)}
          </span>
        )}

        <span className={clsx('text-[10px]', emotionCls)}>
          {emotion !== 'neutral' ? label(emotion) : ''}
        </span>

        <span className="ml-auto text-[10px] font-mono text-gray-600 tabular-nums">
          {timeAgo(item.llm_enriched_at)} ago
        </span>
      </div>

      {/* Row 2: Tactics */}
      {tactics.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {tactics.slice(0, 5).map(t => (
            <span key={t} className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300/80 ring-1 ring-amber-500/10">
              {label(t)}
            </span>
          ))}
        </div>
      )}

      {/* Row 3: Claims */}
      {claims.length > 0 && (
        <div className="mt-1.5 space-y-0.5">
          {claims.slice(0, 2).map((c, i) => (
            <p key={i} className="text-[11px] text-gray-300/80 leading-snug line-clamp-2 italic">
              &ldquo;{c}&rdquo;
            </p>
          ))}
          {claims.length > 2 && (
            <span className="text-[10px] text-gray-600">+{claims.length - 2} more</span>
          )}
        </div>
      )}

      {/* Row 4: Subculture + Geo + Demographics + Model */}
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
        {subcult.map(s => (
          <span key={s} className="rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] text-red-300/80 ring-1 ring-red-500/10">
            {label(s)}
          </span>
        ))}

        {geo && (
          <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-400 ring-1 ring-cyan-500/15">
            {geo}
          </span>
        )}

        {age && (
          <span className="rounded bg-gray-700/50 px-1.5 py-0.5 text-[10px] text-gray-400">
            {label(age)}
          </span>
        )}

        {gender && gender !== 'ambiguous' && (
          <span className="rounded bg-gray-700/50 px-1.5 py-0.5 text-[10px] text-gray-400">
            {label(gender)}
          </span>
        )}

        <span className="ml-auto shrink-0 rounded bg-gray-700/40 px-1.5 py-0.5 text-[9px] font-mono text-gray-600">
          {item.llm_provider?.replace('MultiProvider(triage=5, full=6)', 'multi') ?? '?'}
        </span>
      </div>
    </div>
  )
}

export function ActivityFeed() {
  const { data, isLoading, isError } = useActivityFeed()
  const scrollRef = useRef<HTMLDivElement>(null)
  const prevCountRef = useRef(0)

  useEffect(() => {
    const count = data?.length ?? 0
    if (count > prevCountRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = 0
    }
    prevCountRef.current = count
  }, [data])

  const items = data ?? []
  const interestingCount = items.filter(i => i.narrative_category !== 'other').length

  const header = (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <h2 className="text-sm font-semibold text-white">Intelligence Feed</h2>
        <p className="mt-0.5 text-[10px] text-gray-500">
          Real-time LLM enrichment findings
        </p>
      </div>
      <div className="flex items-center gap-3">
        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
              {items.length} total
            </span>
            {interestingCount > 0 && (
              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-red-400 ring-1 ring-red-500/20">
                {interestingCount} flagged
              </span>
            )}
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="text-[10px] font-mono font-bold text-emerald-400">LIVE</span>
        </div>
      </div>
    </div>
  )

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800/60 bg-gray-900/80 p-4">
        {header}
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-gray-800/40" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800/60 bg-gray-900/80 p-4">
        {header}
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-red-400 font-mono">Failed to load intelligence feed</p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-gray-800/60 bg-gray-900/80 p-4">
      {header}
      {items.length === 0 ? (
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <div className="mx-auto mb-3 h-10 w-10 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
              </svg>
            </div>
            <p className="text-xs text-gray-500">Waiting for enrichment findings</p>
            <p className="mt-1 text-[10px] text-gray-700">Browse social media to capture observations</p>
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="max-h-[calc(100vh-380px)] grid grid-cols-1 lg:grid-cols-2 gap-1.5 overflow-y-auto pr-1"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#374151 transparent' }}
        >
          {items.map(item => (
            <FeedCard key={item.observation_id} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}
