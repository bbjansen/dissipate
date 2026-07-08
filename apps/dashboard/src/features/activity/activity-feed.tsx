'use client';

import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import type { ActivityFeedItem } from '@/features/home/hooks/use-stats';
import { LucideIcon } from '@/shared/components/lucide-icon';
import {
  domainMeta,
  threatMeta,
  emotionMeta,
  sentimentMeta,
  formatEnumLabel,
  formatPlatform,
  notableValues,
} from '@/shared/enrichment/enrichment-labels';

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function FeedCard({ item }: { item: ActivityFeedItem }) {
  const cat = domainMeta(item.narrative_domain);
  const tactics = notableValues(item.manipulation_tactics);
  const claims = item.key_claims ?? [];
  const subcult = notableValues(item.subculture_indicators);
  const geoRaw = item.geographic_signals ?? [];
  const geoArr = Array.isArray(geoRaw) ? geoRaw : [String(geoRaw)];
  const geoFiltered = geoArr.filter((s: string) => s && s !== 'unknown');
  const geo = geoFiltered.length > 0 ? geoFiltered.map(formatEnumLabel).join(', ') : null;
  const emotion = emotionMeta(item.emotional_valence);
  const sentiment = sentimentMeta(item.cc_sentiment);
  const threat = threatMeta(item.threat_level);
  const platform = formatPlatform(item.platform);
  const actor =
    item.threat_actor_type && item.threat_actor_type !== 'none' ? item.threat_actor_type : null;

  const isInteresting = item.narrative_domain !== 'other' || tactics.length > 0;

  return (
    <div
      className={clsx(
        'group rounded-lg border-l-[3px] bg-surface-card px-3 py-2.5 transition-all hover:bg-white/[0.04]',
        cat.border,
        isInteresting && 'ring-1 ring-white/5'
      )}
    >
      {/* Row 1: Category + Threat + Actor + Sentiment + Emotion + Time */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={clsx(
            'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 uppercase tracking-wide',
            cat.badge
          )}
        >
          <LucideIcon name={cat.icon} size={11} strokeWidth={2} className="shrink-0" />
          {formatEnumLabel(item.narrative_domain)}
        </span>

        {threat.badge && (
          <span
            className={clsx(
              'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 uppercase',
              threat.badge
            )}
          >
            <LucideIcon name="shield-alert" size={10} strokeWidth={2} className="shrink-0" />
            {threat.label}
          </span>
        )}

        {actor && (
          <span className="inline-flex items-center rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-400 ring-1 ring-purple-500/20">
            {formatEnumLabel(actor)}
          </span>
        )}

        {sentiment && (
          <span
            className={clsx(
              'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ring-1',
              sentiment.badge
            )}
          >
            {sentiment.label}
          </span>
        )}

        {item.emotional_valence && item.emotional_valence !== 'neutral' && (
          <span className={clsx('text-[10px]', emotion.text)}>{emotion.label}</span>
        )}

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
              {formatEnumLabel(t)}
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

      {/* Row 4: Subculture + Geo + Platform + Model */}
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
        {subcult.map((s) => (
          <span
            key={s}
            className="rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] text-red-300/80 ring-1 ring-red-500/10"
          >
            {formatEnumLabel(s)}
          </span>
        ))}

        {geo && (
          <span className="inline-flex items-center gap-1 rounded bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-400 ring-1 ring-cyan-500/15">
            <LucideIcon name="map-pin" size={10} strokeWidth={2} className="shrink-0" />
            {geo}
          </span>
        )}

        {platform && (
          <span className="rounded bg-gray-700/50 px-1.5 py-0.5 text-[10px] text-content-secondary">
            {platform}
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
