/* eslint-disable max-lines, react-hooks/exhaustive-deps, react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo, useRef } from 'react';
import clsx from 'clsx';
import { useActivityFeed, useOverviewStats } from '@/features/home/hooks/use-stats';
import type { ActivityFeedItem } from '@/features/home/hooks/use-stats';

/* ── stage definitions ─────────────────────────────────────── */

interface Stage {
  id: string;
  label: string;
  color: string; // tailwind border/accent color
  bgColor: string; // background tint
  textColor: string; // count text color
  highlighted?: boolean;
}

const STAGES: Stage[] = [
  {
    id: 'ingested',
    label: 'Ingested',
    color: 'border-slate-500/50',
    bgColor: 'bg-slate-500/5',
    textColor: 'text-slate-400',
  },
  {
    id: 'triaged',
    label: 'Triaged',
    color: 'border-cyan-500/50',
    bgColor: 'bg-cyan-500/5',
    textColor: 'text-cyan-400',
  },
  {
    id: 'enriched',
    label: 'Enriched',
    color: 'border-violet-500/50',
    bgColor: 'bg-violet-500/5',
    textColor: 'text-violet-400',
  },
  {
    id: 'flagged',
    label: 'Flagged',
    color: 'border-rose-500/60',
    bgColor: 'bg-rose-500/5',
    textColor: 'text-rose-400',
    highlighted: true,
  },
  {
    id: 'campaign_linked',
    label: 'Campaign-Linked',
    color: 'border-amber-500/60',
    bgColor: 'bg-amber-500/5',
    textColor: 'text-amber-400',
    highlighted: true,
  },
];

const CATEGORY_BORDER: Record<string, string> = {
  health: 'border-l-green-500',
  election: 'border-l-blue-500',
  economic: 'border-l-amber-500',
  military: 'border-l-red-500',
  technology: 'border-l-purple-500',
  climate: 'border-l-teal-500',
  education: 'border-l-indigo-500',
  justice: 'border-l-orange-500',
  identity: 'border-l-pink-500',
  media: 'border-l-sky-500',
  governance: 'border-l-violet-500',
  other: 'border-l-gray-600',
};

/* ── helpers ──────────────────────────────────────────────── */

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function label(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function isFlagged(item: ActivityFeedItem): boolean {
  const hasTactics = (item.manipulation_tactics ?? []).some((t) => t !== 'none');
  const hasThreat = !!item.threat_level && item.threat_level !== 'none';
  return hasTactics || hasThreat;
}

/* ── compact card ─────────────────────────────────────────── */

function PipelineCard({ item }: { item: ActivityFeedItem }) {
  const borderCls = CATEGORY_BORDER[item.narrative_domain] ?? 'border-l-gray-600';
  const tactics = (item.manipulation_tactics ?? []).filter((t) => t !== 'none');
  const claims = item.key_claims ?? [];
  const detail = tactics[0] ? label(tactics[0]) : (claims[0]?.slice(0, 50) ?? null);

  return (
    <div
      className={clsx(
        'rounded border-l-2 bg-white/[0.02] px-2 py-1 hover:bg-white/[0.04] transition-colors',
        borderCls
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] text-content-secondary truncate">
          {label(item.narrative_domain)}
        </span>
        <span className="text-[8px] font-mono text-content-muted">
          {timeAgo(item.llm_enriched_at)}
        </span>
      </div>
      {detail && <p className="text-[9px] text-content-muted truncate">{detail}</p>}
    </div>
  );
}

/* ── triaged breakdown ────────────────────────────────────── */

function TriagedBreakdown({ items }: { items: ActivityFeedItem[] }) {
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.narrative_domain] = (counts[item.narrative_domain] ?? 0) + 1;
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="px-2.5 pb-1">
      {sorted.slice(0, 5).map(([cat, count]) => (
        <div key={cat} className="flex items-center gap-1.5 py-[2px]">
          <span
            className={clsx('inline-block h-1 w-1 rounded-full shrink-0', {
              'bg-green-400': cat === 'health',
              'bg-blue-400': cat === 'election',
              'bg-amber-400': cat === 'economic',
              'bg-red-400': cat === 'military',
              'bg-purple-400': cat === 'technology',
              'bg-teal-400': cat === 'climate',
              'bg-indigo-400': cat === 'education',
              'bg-orange-400': cat === 'justice',
              'bg-pink-400': cat === 'identity',
              'bg-sky-400': cat === 'media',
              'bg-violet-400': cat === 'governance',
              'bg-gray-500': cat === 'other',
            })}
          />
          <span className="text-[9px] text-content-muted truncate">{label(cat)}</span>
          <span className="ml-auto text-[9px] font-mono text-content-secondary">{count}</span>
        </div>
      ))}
    </div>
  );
}

/* ── single column ────────────────────────────────────────── */

function StageColumn({
  stage,
  items,
  countOverride,
  ratePerMin,
  showBreakdown,
}: {
  stage: Stage;
  items: ActivityFeedItem[];
  countOverride?: number;
  ratePerMin?: number;
  showBreakdown?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const count = countOverride ?? items.length;

  return (
    <div
      className={clsx(
        'flex flex-col rounded-lg border min-w-[190px] w-[190px] shrink-0 bg-surface-card',
        stage.highlighted ? stage.color : 'border-border/40'
      )}
    >
      {/* header */}
      <div className="flex items-center gap-2 px-2.5 py-2 border-b border-border/30">
        <span
          className={clsx('inline-block h-1.5 w-1.5 rounded-full', {
            'bg-slate-400': stage.id === 'ingested',
            'bg-cyan-400': stage.id === 'triaged',
            'bg-violet-400': stage.id === 'enriched',
            'bg-rose-400': stage.id === 'flagged',
            'bg-amber-400': stage.id === 'campaign_linked',
          })}
        />
        <span className="text-[10px] font-medium text-content">{stage.label}</span>
        <span className={clsx('ml-auto text-xs font-mono font-bold', stage.textColor)}>
          {count}
        </span>
      </div>

      {/* rate badge for ingested */}
      {ratePerMin !== undefined && (
        <div className="px-2.5 pt-1.5">
          <span className="text-[9px] font-mono text-content-muted">
            {ratePerMin.toFixed(1)}/min
          </span>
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
        style={{
          maxHeight: '340px',
          scrollbarWidth: 'thin',
          scrollbarColor: '#374151 transparent',
        }}
      >
        {items.length === 0 && countOverride === undefined ? (
          <div className="flex items-center justify-center py-4">
            <span className="text-[10px] text-content-muted">No items</span>
          </div>
        ) : (
          items.slice(0, 50).map((item) => <PipelineCard key={item.observation_id} item={item} />)
        )}
      </div>
    </div>
  );
}

/* ── main component ───────────────────────────────────────── */

export function PipelineKanban() {
  const { data: feedItems, isLoading, isError } = useActivityFeed();
  const { data: stats } = useOverviewStats();
  const items = feedItems ?? [];

  // split items into stage buckets
  const buckets = useMemo(() => {
    const enriched = [...items];
    const flagged = items.filter(isFlagged);
    // campaign-linked: items that have extracted_entities (proxy for campaign linkage)
    const campaignLinked = items.filter(
      (i) =>
        i.extracted_entities &&
        Array.isArray(i.extracted_entities) &&
        i.extracted_entities.length > 0 &&
        isFlagged(i)
    );
    return { enriched, flagged, campaignLinked };
  }, [items]);

  // compute approximate rate (items in last 10 minutes)
  const ratePerMin = useMemo(() => {
    if (items.length === 0) return 0;
    const now = Date.now();
    const tenMinAgo = now - 10 * 60 * 1000;
    const recent = items.filter((i) => new Date(i.llm_enriched_at).getTime() > tenMinAgo);
    return recent.length / 10;
  }, [items]);

  // ingested count from overview stats
  const ingestedCount = stats?.observations ?? items.length;

  if (isLoading) {
    return (
      <div className="flex gap-2 overflow-x-auto h-full">
        {STAGES.map((s) => (
          <div
            key={s.id}
            className="min-w-[200px] w-[200px] h-48 animate-pulse rounded-lg bg-surface-secondary/40 shrink-0"
          />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex items-center justify-center py-8">
        <p className="text-xs text-red-400 font-mono">Failed to load pipeline data</p>
      </div>
    );
  }

  return (
    <div
      className="flex gap-2 overflow-x-auto h-full pb-2"
      style={{ scrollbarWidth: 'thin', scrollbarColor: '#374151 transparent' }}
    >
      {/* Ingested */}
      <StageColumn
        stage={STAGES[0]}
        items={[]}
        countOverride={ingestedCount}
        ratePerMin={ratePerMin}
      />

      {/* Triaged */}
      <StageColumn stage={STAGES[1]} items={items} countOverride={items.length} showBreakdown />

      {/* Enriched */}
      <StageColumn stage={STAGES[2]} items={buckets.enriched} />

      {/* Flagged */}
      <StageColumn stage={STAGES[3]} items={buckets.flagged} />

      {/* Campaign-Linked */}
      <StageColumn stage={STAGES[4]} items={buckets.campaignLinked} />
    </div>
  );
}
