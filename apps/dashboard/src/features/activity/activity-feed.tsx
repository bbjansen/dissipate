/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import type { ActivityFeedItem } from '@/features/home/hooks/use-stats';

const CATEGORY_CONFIG: Record<string, { border: string; badge: string; icon: string }> = {
  health: {
    border: 'border-l-green-500',
    badge: 'bg-green-500/15 text-green-400 ring-green-500/20',
    icon: 'health',
  },
  election: {
    border: 'border-l-blue-500',
    badge: 'bg-blue-500/15 text-blue-400 ring-blue-500/20',
    icon: 'ballot',
  },
  economic: {
    border: 'border-l-amber-500',
    badge: 'bg-amber-500/15 text-amber-400 ring-amber-500/20',
    icon: 'chart',
  },
  military: {
    border: 'border-l-red-500',
    badge: 'bg-red-500/15 text-red-400 ring-red-500/20',
    icon: 'shield',
  },
  technology: {
    border: 'border-l-purple-500',
    badge: 'bg-purple-500/15 text-purple-400 ring-purple-500/20',
    icon: 'tech',
  },
  climate: {
    border: 'border-l-teal-500',
    badge: 'bg-teal-500/15 text-teal-400 ring-teal-500/20',
    icon: 'leaf',
  },
  education: {
    border: 'border-l-indigo-500',
    badge: 'bg-indigo-500/15 text-indigo-400 ring-indigo-500/20',
    icon: 'book',
  },
  justice: {
    border: 'border-l-orange-500',
    badge: 'bg-orange-500/15 text-orange-400 ring-orange-500/20',
    icon: 'scale',
  },
  identity: {
    border: 'border-l-pink-500',
    badge: 'bg-pink-500/15 text-pink-400 ring-pink-500/20',
    icon: 'people',
  },
  media: {
    border: 'border-l-sky-500',
    badge: 'bg-sky-500/15 text-sky-400 ring-sky-500/20',
    icon: 'media',
  },
  governance: {
    border: 'border-l-violet-500',
    badge: 'bg-violet-500/15 text-violet-400 ring-violet-500/20',
    icon: 'gov',
  },
  other: {
    border: 'border-l-gray-600',
    badge: 'bg-gray-700/40 text-content-secondary ring-gray-600/20',
    icon: 'dot',
  },
};

const DEFAULT_CATEGORY = {
  border: 'border-l-gray-600',
  badge: 'bg-gray-700/40 text-content-secondary ring-gray-600/20',
  icon: 'dot',
};

const THREAT_BADGE: Record<string, string> = {
  actionable: 'bg-red-500/20 text-red-300 ring-red-500/30',
  explicit: 'bg-red-500/15 text-red-400 ring-red-500/20',
  veiled: 'bg-orange-500/15 text-orange-400 ring-orange-500/20',
  implicit: 'bg-amber-500/15 text-amber-400 ring-amber-500/20',
  none: '',
};

const EMOTION_ICON: Record<string, string> = {
  anger: 'text-red-400',
  outrage: 'text-red-300',
  fear: 'text-amber-400',
  hope: 'text-emerald-400',
  pride: 'text-blue-400',
  neutral: 'text-content-muted',
};

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function label(s: string | undefined | null): string {
  if (!s) return '';
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function FeedCard({ item }: { item: ActivityFeedItem }) {
  const cat = CATEGORY_CONFIG[item.narrative_domain] ?? DEFAULT_CATEGORY;
  const tactics = (item.manipulation_tactics ?? []).filter((t) => t !== 'none');
  const claims = item.key_claims ?? [];
  const subcult = (item.subculture_indicators ?? []).filter((s) => s !== 'none');
  const geoRaw = item.geographic_signals ?? [];
  const geoArr = Array.isArray(geoRaw) ? geoRaw : [String(geoRaw)];
  const geoFiltered = geoArr.filter((s: string) => s && s !== 'unknown');
  const geo = geoFiltered.length > 0 ? geoFiltered.join(', ') : null;
  const emotion = item.emotional_valence ?? 'neutral';
  const emotionCls = EMOTION_ICON[emotion] ?? 'text-content-muted';
  const threatCls = item.threat_level ? THREAT_BADGE[item.threat_level] : '';
  const age =
    item.author_age_range && item.author_age_range !== 'unknown' ? item.author_age_range : null;
  const gender =
    item.author_gender_signals && item.author_gender_signals !== 'unknown'
      ? item.author_gender_signals
      : null;

  const isInteresting = item.narrative_domain !== 'other' || tactics.length > 0;

  return (
    <div
      className={clsx(
        'group rounded-lg border-l-[3px] bg-surface-card px-3 py-2.5 transition-all hover:bg-white/[0.04]',
        cat.border,
        isInteresting && 'ring-1 ring-white/5'
      )}
    >
      {/* Row 1: Category + Threat + Actor + Emotion + Time */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={clsx(
            'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 uppercase tracking-wide',
            cat.badge
          )}
        >
          {label(item.narrative_domain)}
        </span>

        {item.threat_level && threatCls && (
          <span
            className={clsx(
              'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 uppercase',
              threatCls
            )}
          >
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

        <span className="ml-auto text-[10px] font-mono text-content-muted tabular-nums">
          {timeAgo(item.llm_enriched_at)} ago
        </span>
      </div>

      {/* Row 2: Tactics */}
      {tactics.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {tactics.slice(0, 5).map((t) => (
            <span
              key={t}
              className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300/80 ring-1 ring-amber-500/10"
            >
              {label(t)}
            </span>
          ))}
        </div>
      )}

      {/* Row 3: Claims */}
      {claims.length > 0 && (
        <div className="mt-1.5 space-y-0.5">
          {claims.slice(0, 2).map((c, i) => (
            <p key={i} className="text-[11px] text-content/80 leading-snug line-clamp-2 italic">
              &ldquo;{c}&rdquo;
            </p>
          ))}
          {claims.length > 2 && (
            <span className="text-[10px] text-content-muted">+{claims.length - 2} more</span>
          )}
        </div>
      )}

      {/* Row 4: Subculture + Geo + Demographics + Model */}
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
        {subcult.map((s) => (
          <span
            key={s}
            className="rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] text-red-300/80 ring-1 ring-red-500/10"
          >
            {label(s)}
          </span>
        ))}

        {geo && (
          <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-400 ring-1 ring-cyan-500/15">
            {geo}
          </span>
        )}

        {age && (
          <span className="rounded bg-gray-700/50 px-1.5 py-0.5 text-[10px] text-content-secondary">
            {label(age)}
          </span>
        )}

        {gender && gender !== 'ambiguous' && (
          <span className="rounded bg-gray-700/50 px-1.5 py-0.5 text-[10px] text-content-secondary">
            {label(gender)}
          </span>
        )}

        <span className="ml-auto shrink-0 rounded bg-surface-secondary/40 px-1.5 py-0.5 text-[9px] font-mono text-content-muted">
          {item.llm_provider?.replace('MultiProvider(triage=5, full=6)', 'multi') ?? '?'}
        </span>
      </div>
    </div>
  );
}

export function ActivityFeed({ items }: { items: ActivityFeedItem[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);

  useEffect(() => {
    if (items.length > prevCountRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    prevCountRef.current = items.length;
  }, [items]);

  return (
    <div
      ref={scrollRef}
      className="h-full grid grid-cols-1 lg:grid-cols-2 gap-1.5 overflow-y-auto pr-1"
      style={{ scrollbarWidth: 'thin', scrollbarColor: '#374151 transparent' }}
    >
      {items.map((item) => (
        <FeedCard key={item.observation_id} item={item} />
      ))}
    </div>
  );
}
