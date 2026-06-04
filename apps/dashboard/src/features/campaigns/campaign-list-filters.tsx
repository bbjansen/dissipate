/* eslint-disable @typescript-eslint/no-explicit-any, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useMemo, useCallback, useRef } from 'react';
import { useCampaignFilters, type CampaignFilters } from './campaign-filter-context';
import { SaveViewButton } from '@/shared/components/save-view-button';
import type { CampaignState } from './campaign.types';
import {
  EDGE_COLOR_MAP,
  EDGE_LABEL_MAP,
  type EdgeType,
} from '@/features/network/network.constants';

const STATES: CampaignState[] = [
  'candidate',
  'detected',
  'under_review',
  'confirmed',
  'disputed',
  'retracted',
  'archived',
  'superseded',
];

const STATE_CHIP_STYLES: Record<CampaignState, string> = {
  candidate: 'border-slate-500 text-slate-400 hover:bg-slate-500/20',
  detected: 'border-blue-500 text-blue-400 hover:bg-blue-500/20',
  under_review: 'border-amber-500 text-amber-400 hover:bg-amber-500/20',
  confirmed: 'border-green-500 text-green-400 hover:bg-green-500/20',
  disputed: 'border-orange-500 text-orange-400 hover:bg-orange-500/20',
  retracted: 'border-red-500 text-red-400 hover:bg-red-500/20',
  archived: 'border-gray-600 text-content-muted hover:bg-gray-600/20',
  superseded: 'border-violet-500 text-violet-400 hover:bg-violet-500/20',
};

const STATE_CHIP_ACTIVE: Record<CampaignState, string> = {
  candidate: 'bg-slate-500/30 border-slate-400 text-slate-200',
  detected: 'bg-blue-500/30 border-blue-400 text-blue-200',
  under_review: 'bg-amber-500/30 border-amber-400 text-amber-200',
  confirmed: 'bg-green-500/30 border-green-400 text-green-200',
  disputed: 'bg-orange-500/30 border-orange-400 text-orange-200',
  retracted: 'bg-red-500/30 border-red-400 text-red-200',
  archived: 'bg-gray-600/30 border-gray-500 text-content',
  superseded: 'bg-violet-500/30 border-violet-400 text-violet-200',
};

const PLATFORMS = [
  'x_twitter',
  'facebook',
  'instagram',
  'telegram',
  'youtube',
  'reddit',
  'tiktok',
  'bluesky',
  'mastodon',
  'threads',
];

const PLATFORM_COLORS: Record<string, { bg: string; text: string; dot: string; activeBg: string }> =
  {
    x_twitter: {
      bg: 'bg-sky-900/40',
      text: 'text-sky-400',
      dot: 'bg-sky-400',
      activeBg: 'bg-sky-500/30 ring-1 ring-sky-400/40',
    },
    facebook: {
      bg: 'bg-blue-900/40',
      text: 'text-blue-400',
      dot: 'bg-blue-400',
      activeBg: 'bg-blue-500/30 ring-1 ring-blue-400/40',
    },
    instagram: {
      bg: 'bg-pink-900/40',
      text: 'text-pink-400',
      dot: 'bg-pink-400',
      activeBg: 'bg-pink-500/30 ring-1 ring-pink-400/40',
    },
    telegram: {
      bg: 'bg-cyan-900/40',
      text: 'text-accent',
      dot: 'bg-cyan-400',
      activeBg: 'bg-cyan-500/30 ring-1 ring-cyan-400/40',
    },
    youtube: {
      bg: 'bg-red-900/40',
      text: 'text-red-400',
      dot: 'bg-red-400',
      activeBg: 'bg-red-500/30 ring-1 ring-red-400/40',
    },
    reddit: {
      bg: 'bg-orange-900/40',
      text: 'text-orange-400',
      dot: 'bg-orange-400',
      activeBg: 'bg-orange-500/30 ring-1 ring-orange-400/40',
    },
    tiktok: {
      bg: 'bg-fuchsia-900/40',
      text: 'text-fuchsia-400',
      dot: 'bg-fuchsia-400',
      activeBg: 'bg-fuchsia-500/30 ring-1 ring-fuchsia-400/40',
    },
    bluesky: {
      bg: 'bg-blue-900/40',
      text: 'text-blue-400',
      dot: 'bg-blue-400',
      activeBg: 'bg-blue-500/30 ring-1 ring-blue-400/40',
    },
    mastodon: {
      bg: 'bg-indigo-900/40',
      text: 'text-indigo-400',
      dot: 'bg-indigo-400',
      activeBg: 'bg-indigo-500/30 ring-1 ring-indigo-400/40',
    },
    threads: {
      bg: 'bg-gray-800/40',
      text: 'text-gray-400',
      dot: 'bg-gray-400',
      activeBg: 'bg-gray-600/30 ring-1 ring-gray-400/40',
    },
  };

const COORDINATION_TYPES: EdgeType[] = [
  'co_timing',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'semantic_similarity',
  'cross_platform',
];

function formatStateLabel(state: CampaignState): string {
  return state.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const PLATFORM_LABELS: Record<string, string> = {
  x_twitter: 'X (Twitter)',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  reddit: 'Reddit',
  telegram: 'Telegram',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  threads: 'Threads',
};

function formatPlatformLabel(p: string): string {
  return PLATFORM_LABELS[p] ?? p.charAt(0).toUpperCase() + p.slice(1);
}

/** Dual-thumb range slider for coordination score */
function DualRangeSlider({
  min,
  max,
  step,
  valueMin,
  valueMax,
  onChange,
  accentColor,
}: {
  min: number;
  max: number;
  step: number;
  valueMin: number;
  valueMax: number;
  onChange: (low: number, high: number) => void;
  accentColor: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  const lowPct = ((valueMin - min) / (max - min)) * 100;
  const highPct = ((valueMax - min) / (max - min)) * 100;

  return (
    <div className="relative h-6 w-full select-none" ref={trackRef}>
      {/* Background track */}
      <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-gray-800" />
      {/* Active range */}
      <div
        className={`absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full ${accentColor}`}
        style={{ left: `${lowPct}%`, width: `${highPct - lowPct}%` }}
      />
      {/* Min thumb */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={valueMin}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v <= valueMax) onChange(v, valueMax);
        }}
        className="pointer-events-none absolute top-0 z-20 h-6 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_6px_rgba(6,182,212,0.5)] [&::-webkit-slider-thumb]:cursor-pointer"
      />
      {/* Max thumb */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={valueMax}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v >= valueMin) onChange(valueMin, v);
        }}
        className="pointer-events-none absolute top-0 z-30 h-6 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_6px_rgba(6,182,212,0.5)] [&::-webkit-slider-thumb]:cursor-pointer"
      />
    </div>
  );
}

export function CampaignListFilters() {
  const ctx = useCampaignFilters();
  const { filters, resetFilters, setFilter } = ctx;
  // Compat shim — Zustand used partial updates, new context uses key-value
  const setFilters = useCallback(
    (partial: Partial<CampaignFilters>) => {
      for (const [key, value] of Object.entries(partial)) {
        setFilter(key as keyof CampaignFilters, value as any);
      }
    },
    [setFilter]
  );
  const [expanded, setExpanded] = useState(false);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.status !== 'all') count++;
    if (filters.platforms.length > 0) count++;
    if (filters.coordination_score_min > 0 || filters.coordination_score_max < 1) count++;
    if (filters.date_from || filters.date_to) count++;
    if (filters.coordination_types.length > 0) count++;
    return count;
  }, [filters]);

  const hasActiveFilters = activeFilterCount > 0;

  const togglePlatform = useCallback(
    (platform: string) => {
      const current = filters.platforms;
      const next = current.includes(platform)
        ? current.filter((p) => p !== platform)
        : [...current, platform];
      setFilters({ platforms: next });
    },
    [filters.platforms, setFilters]
  );

  const toggleCoordinationType = useCallback(
    (edgeType: string) => {
      const current = filters.coordination_types;
      const next = current.includes(edgeType)
        ? current.filter((t) => t !== edgeType)
        : [...current, edgeType];
      setFilters({ coordination_types: next });
    },
    [filters.coordination_types, setFilters]
  );

  const removeFilter = useCallback(
    (key: string) => {
      switch (key) {
        case 'status':
          setFilters({ status: 'all' });
          break;
        case 'platforms':
          setFilters({ platforms: [] });
          break;
        case 'score_range':
          setFilters({ coordination_score_min: 0, coordination_score_max: 1 });
          break;
        case 'date_range':
          setFilters({ date_from: '', date_to: '' });
          break;
        case 'coordination_types':
          setFilters({ coordination_types: [] });
          break;
      }
    },
    [setFilters]
  );

  /** Build active filter chips for display above the list */
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string }[] = [];
    if (filters.status !== 'all') {
      chips.push({
        key: 'status',
        label: `Status: ${formatStateLabel(filters.status as CampaignState)}`,
      });
    }
    if (filters.platforms.length > 0) {
      chips.push({
        key: 'platforms',
        label: `Platforms: ${filters.platforms.map(formatPlatformLabel).join(', ')}`,
      });
    }
    if (filters.coordination_score_min > 0 || filters.coordination_score_max < 1) {
      chips.push({
        key: 'score_range',
        label: `Score: ${Math.round(filters.coordination_score_min * 100)}%-${Math.round(filters.coordination_score_max * 100)}%`,
      });
    }
    if (filters.date_from || filters.date_to) {
      const from = filters.date_from ?? '...';
      const to = filters.date_to ?? '...';
      chips.push({ key: 'date_range', label: `Date: ${from} to ${to}` });
    }
    if (filters.coordination_types.length > 0) {
      chips.push({
        key: 'coordination_types',
        label: `Types: ${filters.coordination_types.map((t) => EDGE_LABEL_MAP[t as EdgeType] ?? t).join(', ')}`,
      });
    }
    return chips;
  }, [filters]);

  const getFilters = useCallback(() => {
    const result: Record<string, string> = {};
    if (filters.status) result.status = filters.status;
    if (filters.platforms.length > 0) result.platforms = filters.platforms.join(',');
    if (filters.coordination_score_min > 0)
      result.score_min = String(filters.coordination_score_min);
    if (filters.coordination_score_max < 1)
      result.score_max = String(filters.coordination_score_max);
    if (filters.date_from) result.date_from = filters.date_from;
    if (filters.date_to) result.date_to = filters.date_to;
    if (filters.coordination_types.length > 0)
      result.coordination_types = filters.coordination_types.join(',');
    return result;
  }, [filters]);

  return (
    <div className="space-y-3">
      {/* Filter toggle button */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => setExpanded((prev) => !prev)}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-all ${
            expanded
              ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
              : 'border-border bg-gray-800/60 text-content hover:border-gray-600 hover:text-white'
          }`}
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z"
            />
          </svg>
          Filters
          {activeFilterCount > 0 && (
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-cyan-500 px-1.5 text-[10px] font-bold text-gray-950">
              {activeFilterCount}
            </span>
          )}
          <svg
            className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-content-secondary transition-colors hover:border-gray-600 hover:text-white"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            Clear all
          </button>
        )}

        <SaveViewButton page="/campaigns" getFilters={getFilters} />
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300"
            >
              {chip.label}
              <button
                onClick={() => removeFilter(chip.key)}
                className="flex h-4 w-4 items-center justify-center rounded-full transition-colors hover:bg-cyan-500/30"
                aria-label={`Remove ${chip.label} filter`}
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Collapsible filter panel */}
      {expanded && (
        <div className="space-y-5 rounded-lg bg-white/[0.02] p-5 animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Status chips */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">
              Status
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STATES.map((state) => {
                const isActive = filters.status === state;
                return (
                  <button
                    key={state}
                    aria-label={`Filter by ${formatStateLabel(state)}`}
                    aria-pressed={isActive}
                    onClick={() => setFilters({ status: isActive ? 'all' : state })}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                      isActive ? STATE_CHIP_ACTIVE[state] : STATE_CHIP_STYLES[state]
                    }`}
                  >
                    {formatStateLabel(state)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Platform multi-select pills */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">
              Platforms
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => {
                const colors = PLATFORM_COLORS[p] ?? PLATFORM_COLORS.twitter;
                const isActive = filters.platforms.includes(p);
                return (
                  <button
                    key={p}
                    aria-label={`Toggle ${formatPlatformLabel(p)} platform filter`}
                    aria-pressed={isActive}
                    onClick={() => togglePlatform(p)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                      isActive
                        ? `${colors.activeBg} ${colors.text}`
                        : `border border-border text-content-secondary hover:border-gray-600 hover:text-white`
                    }`}
                  >
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${isActive ? colors.dot : 'bg-gray-600'}`}
                    />
                    {formatPlatformLabel(p)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Coordination score range slider */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-content-muted">
                Coordination Score Range
              </p>
              <span className="font-mono text-xs text-accent">
                {Math.round(filters.coordination_score_min * 100)}% &ndash;{' '}
                {Math.round(filters.coordination_score_max * 100)}%
              </span>
            </div>
            <div className="max-w-md">
              <DualRangeSlider
                min={0}
                max={1}
                step={0.05}
                valueMin={filters.coordination_score_min}
                valueMax={filters.coordination_score_max}
                onChange={(low, high) =>
                  setFilters({ coordination_score_min: low, coordination_score_max: high })
                }
                accentColor="bg-cyan-500"
              />
              <div className="mt-1 flex justify-between text-[10px] text-content-muted">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* Date range picker */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">
              Date Range
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="date-from" className="text-xs text-content-muted">
                  From
                </label>
                <input
                  id="date-from"
                  type="date"
                  value={filters.date_from ?? ''}
                  onChange={(e) => setFilters({ date_from: e.target.value || '' })}
                  className="rounded-md border border-border bg-gray-800 px-3 py-1.5 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 [color-scheme:dark]"
                />
              </div>
              <span className="text-content-muted">-</span>
              <div className="flex items-center gap-2">
                <label htmlFor="date-to" className="text-xs text-content-muted">
                  To
                </label>
                <input
                  id="date-to"
                  type="date"
                  value={filters.date_to ?? ''}
                  onChange={(e) => setFilters({ date_to: e.target.value || '' })}
                  className="rounded-md border border-border bg-gray-800 px-3 py-1.5 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 [color-scheme:dark]"
                />
              </div>
              {(filters.date_from || filters.date_to) && (
                <button
                  onClick={() => setFilters({ date_from: '', date_to: '' })}
                  className="text-xs text-content-muted transition-colors hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Coordination type checkboxes */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">
              Coordination Type
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {COORDINATION_TYPES.map((edgeType) => {
                const isChecked = filters.coordination_types.includes(edgeType);
                const color = EDGE_COLOR_MAP[edgeType];
                return (
                  <label
                    key={edgeType}
                    className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-all ${
                      isChecked
                        ? 'border-gray-600 bg-gray-800/80 text-content'
                        : 'border-border text-content-muted hover:border-border hover:text-white-secondary'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleCoordinationType(edgeType)}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isChecked ? 'border-transparent' : 'border-gray-600 bg-gray-800'
                      }`}
                      style={isChecked ? { backgroundColor: color } : undefined}
                    >
                      {isChecked && (
                        <svg
                          className="h-3 w-3 text-content"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    {EDGE_LABEL_MAP[edgeType]}
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
