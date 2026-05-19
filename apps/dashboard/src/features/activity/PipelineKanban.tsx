'use client'

import { useMemo, useRef } from 'react'
import clsx from 'clsx'
import { useActivityFeed, useOverviewStats } from '@/features/home/hooks/useStats'
import type { ActivityFeedItem } from '@/features/home/hooks/useStats'

/* ── stage definitions ─────────────────────────────────────── */

interface Stage {
  id: string
  label: string
  color: string       // tailwind border/accent color
  bgColor: string     // background tint
  textColor: string   // count text color
  highlighted?: boolean
}

const STAGES: Stage[] = [
  { id: 'ingested',         label: 'Ingested',         color: 'border-slate-500/50',  bgColor: 'bg-slate-500/5',    textColor: 'text-slate-400' },
  { id: 'triaged',          label: 'Triaged',          color: 'border-cyan-500/50',   bgColor: 'bg-cyan-500/5',     textColor: 'text-cyan-400' },
  { id: 'enriched',         label: 'Enriched',         color: 'border-violet-500/50', bgColor: 'bg-violet-500/5',   textColor: 'text-violet-400' },
  { id: 'flagged',          label: 'Flagged',          color: 'border-rose-500/60',   bgColor: 'bg-rose-500/5',     textColor: 'text-rose-400',    highlighted: true },
  { id: 'campaign_linked',  label: 'Campaign-Linked',  color: 'border-amber-500/60',  bgColor: 'bg-amber-500/5',    textColor: 'text-amber-400',   highlighted: true },
]

/* ── category badge colors (matching existing palette) ────── */

const CATEGORY_BADGE: Record<string, string> = {
  social_unrest:      'bg-red-500/15 text-red-400 ring-red-500/20',
  election_integrity: 'bg-orange-500/15 text-orange-400 ring-orange-500/20',
  health:             'bg-blue-500/15 text-blue-400 ring-blue-500/20',
  economic:           'bg-yellow-500/15 text-yellow-400 ring-yellow-500/20',
  military:           'bg-emerald-500/15 text-emerald-400 ring-emerald-500/20',
  immigration:        'bg-violet-500/15 text-violet-400 ring-violet-500/20',
  other:              'bg-gray-700/40 text-gray-400 ring-gray-600/20',
}

const CATEGORY_BORDER: Record<string, string> = {
  social_unrest:      'border-l-red-500',
  election_integrity: 'border-l-orange-500',
  health:             'border-l-blue-500',
  economic:           'border-l-yellow-500',
  military:           'border-l-emerald-500',
  immigration:        'border-l-violet-500',
  other:              'border-l-gray-600',
}

/* ── helpers ──────────────────────────────────────────────── */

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

function isFlagged(item: ActivityFeedItem): boolean {
  const hasTactics = (item.manipulation_tactics ?? []).some(t => t !== 'none')
  const hasThreat = !!item.threat_level && item.threat_level !== 'none'
  return hasTactics || hasThreat
}

/* ── compact card ─────────────────────────────────────────── */

function PipelineCard({ item }: { item: ActivityFeedItem }) {
  const borderCls = CATEGORY_BORDER[item.narrative_category] ?? 'border-l-gray-600'
  const tactics = (item.manipulation_tactics ?? []).filter(t => t !== 'none')
  const claims = item.key_claims ?? []
  const detail = tactics[0] ? label(tactics[0]) : claims[0]?.slice(0, 50) ?? null

  return (
    <div className={clsx('rounded border-l-2 bg-white/[0.02] px-2 py-1 hover:bg-white/[0.04] transition-colors', borderCls)}>
      <div className="flex items-center justify-between">
        <span className="text-[9px] text-gray-400 truncate">{label(item.narrative_category)}</span>
        <span className="text-[8px] font-mono text-gray-600">{timeAgo(item.llm_enriched_at)}</span>
      </div>
      {detail && <p className="text-[9px] text-gray-500 truncate">{detail}</p>}
    </div>
  )
}

/* ── triaged breakdown ────────────────────────────────────── */

function TriagedBreakdown({ items }: { items: ActivityFeedItem[] }) {
  const counts: Record<string, number> = {}
  for (const item of items) {
    counts[item.narrative_category] = (counts[item.narrative_category] ?? 0) + 1
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1])

  return (
    <div className="px-2.5 pb-1">
      {sorted.slice(0, 5).map(([cat, count]) => (
        <div key={cat} className="flex items-center gap-1.5 py-[2px]">
          <span className={clsx('inline-block h-1 w-1 rounded-full shrink-0', {
            'bg-red-400': cat === 'social_unrest', 'bg-orange-400': cat === 'election_integrity',
            'bg-blue-400': cat === 'health', 'bg-yellow-400': cat === 'economic',
            'bg-emerald-400': cat === 'military', 'bg-violet-400': cat === 'immigration',
            'bg-gray-500': cat === 'other',
          })} />
          <span className="text-[9px] text-gray-500 truncate">{label(cat)}</span>
          <span className="ml-auto text-[9px] font-mono text-gray-400">{count}</span>
        </div>
      ))}
    </div>
  )
}

/* ── single column ────────────────────────────────────────── */

function StageColumn({ stage, items, countOverride, ratePerMin, showBreakdown }: {
  stage: Stage
  items: ActivityFeedItem[]
  countOverride?: number
  ratePerMin?: number
  showBreakdown?: boolean
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const count = countOverride ?? items.length

  return (
    <div className={clsx(
      'flex flex-col rounded-lg border min-w-[190px] w-[190px] shrink-0 bg-gray-900/40',
      stage.highlighted ? stage.color : 'border-gray-800/40',
    )}>
      {/* header */}
      <div className="flex items-center gap-2 px-2.5 py-2 border-b border-gray-800/30">
        <span className={clsx('inline-block h-1.5 w-1.5 rounded-full', {
          'bg-slate-400': stage.id === 'ingested',
          'bg-cyan-400': stage.id === 'triaged',
          'bg-violet-400': stage.id === 'enriched',
          'bg-rose-400': stage.id === 'flagged',
          'bg-amber-400': stage.id === 'campaign_linked',
        })} />
        <span className="text-[10px] font-medium text-gray-300">{stage.label}</span>
        <span className={clsx('ml-auto text-xs font-mono font-bold', stage.textColor)}>{count}</span>
      </div>

      {/* rate badge for ingested */}
      {ratePerMin !== undefined && (
        <div className="px-2.5 pt-1.5">
          <span className="text-[9px] font-mono text-gray-500">{ratePerMin.toFixed(1)}/min</span>
        </div>
      )}

      {/* triaged breakdown */}
      {showBreakdown && items.length > 0 && (
        <div className="pt-1.5">
          <TriagedBreakdown items={items} />
        </div>
      )}

      {/* card list */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-1.5 py-1.5 space-y-1"
        style={{ maxHeight: '340px', scrollbarWidth: 'thin', scrollbarColor: '#374151 transparent' }}
      >
        {items.length === 0 && countOverride === undefined ? (
          <div className="flex items-center justify-center py-4">
            <span className="text-[10px] text-gray-700">No items</span>
          </div>
        ) : (
          items.slice(0, 50).map(item => (
            <PipelineCard key={item.observation_id} item={item} />
          ))
        )}
      </div>
    </div>
  )
}

/* ── main component ───────────────────────────────────────── */

export function PipelineKanban() {
  const { data: feedItems, isLoading, isError } = useActivityFeed()
  const { data: stats } = useOverviewStats()
  const items = feedItems ?? []

  // split items into stage buckets
  const buckets = useMemo(() => {
    const enriched = [...items]
    const flagged = items.filter(isFlagged)
    // campaign-linked: items that have extracted_entities (proxy for campaign linkage)
    const campaignLinked = items.filter(i =>
      i.extracted_entities && Array.isArray(i.extracted_entities) && i.extracted_entities.length > 0
      && isFlagged(i)
    )
    return { enriched, flagged, campaignLinked }
  }, [items])

  // compute approximate rate (items in last 10 minutes)
  const ratePerMin = useMemo(() => {
    if (items.length === 0) return 0
    const now = Date.now()
    const tenMinAgo = now - 10 * 60 * 1000
    const recent = items.filter(i => new Date(i.llm_enriched_at).getTime() > tenMinAgo)
    return recent.length / 10
  }, [items])

  // ingested count from overview stats
  const ingestedCount = stats?.observations ?? items.length

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800/60 bg-gray-900/80 p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-white">Analysis Pipeline</h2>
          <p className="text-[10px] text-gray-500">Observation flow through detection stages</p>
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {STAGES.map(s => (
            <div key={s.id} className="min-w-[200px] w-[200px] h-48 animate-pulse rounded-lg bg-gray-800/40 shrink-0" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800/60 bg-gray-900/80 p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-white">Analysis Pipeline</h2>
        </div>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-red-400 font-mono">Failed to load pipeline data</p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-gray-800/60 bg-gray-900/80 p-4">
      {/* header */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Analysis Pipeline</h2>
          <p className="text-[10px] text-gray-500">Real-time observation flow through detection stages</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
            {items.length} enriched
          </span>
          {buckets.flagged.length > 0 && (
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-red-400 ring-1 ring-red-500/20">
              {buckets.flagged.length} flagged
            </span>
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

      {/* kanban columns — horizontal scroll */}
      <div className="flex gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin', scrollbarColor: '#374151 transparent' }}>
        {/* Ingested */}
        <StageColumn
          stage={STAGES[0]}
          items={[]}
          countOverride={ingestedCount}
          ratePerMin={ratePerMin}
        />

        {/* Triaged */}
        <StageColumn
          stage={STAGES[1]}
          items={items}
          countOverride={items.length}
          showBreakdown
        />

        {/* Enriched */}
        <StageColumn
          stage={STAGES[2]}
          items={buckets.enriched}
        />

        {/* Flagged */}
        <StageColumn
          stage={STAGES[3]}
          items={buckets.flagged}
        />

        {/* Campaign-Linked */}
        <StageColumn
          stage={STAGES[4]}
          items={buckets.campaignLinked}
        />
      </div>
    </div>
  )
}
