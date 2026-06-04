/* eslint-disable jsx-a11y/label-has-associated-control, max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import clsx from 'clsx';
import { SaveViewButton } from '@/shared/components/save-view-button';
import { PLATFORMS, PLATFORM_BADGES } from './account.types';

interface Props {
  minAutomation: number;
  minCoordination: number;
  platform: string;
  sort: string;
  order: 'asc' | 'desc';
  search: string;
  onMinAutomationChange: (val: number) => void;
  onMinCoordinationChange: (val: number) => void;
  onPlatformChange: (val: string) => void;
  onSortChange: (val: string) => void;
  onOrderChange: (val: 'asc' | 'desc') => void;
  onSearchChange: (val: string) => void;
}

const SORT_OPTIONS = [
  { value: 'coordination_score', label: 'Coordination Score' },
  { value: 'automation_score', label: 'Automation Score' },
  { value: 'observation_count', label: 'Observation Count' },
  { value: 'last_seen_at', label: 'Last Seen' },
];

function sliderThumbColor(value: number): string {
  if (value >= 0.8) return 'accent-red-500';
  if (value >= 0.6) return 'accent-amber-500';
  if (value >= 0.3) return 'accent-yellow-500';
  return 'accent-emerald-500';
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
  return PLATFORM_LABELS[p] ?? p.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AccountFilters({
  minAutomation,
  minCoordination,
  platform,
  sort,
  order,
  search,
  onMinAutomationChange,
  onMinCoordinationChange,
  onPlatformChange,
  onSortChange,
  onOrderChange,
  onSearchChange,
}: Props) {
  const [localSearch, setLocalSearch] = useState(search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function handleSearchInput(value: string) {
    setLocalSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSearchChange(value);
    }, 300);
  }

  const getFilters = useCallback(() => {
    const result: Record<string, string> = {};
    if (minAutomation > 0) result.min_automation = String(minAutomation);
    if (minCoordination > 0) result.min_coordination = String(minCoordination);
    if (platform) result.platform = platform;
    if (sort !== 'coordination_score') result.sort = sort;
    if (order !== 'desc') result.order = order;
    if (search) result.search = search;
    return result;
  }, [minAutomation, minCoordination, platform, sort, order, search]);

  return (
    <div className="p-5">
      <div className="mb-4 flex items-center justify-end">
        <SaveViewButton page="/accounts" getFilters={getFilters} />
      </div>

      {/* Search bar */}
      <div className="mb-4">
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={localSearch}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder="Search by pseudonym or account ID..."
            className="w-full rounded-lg border border-border bg-gray-800/80 py-2 pl-9 pr-3 text-xs text-content placeholder-content-muted transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
          />
          {localSearch && (
            <button
              onClick={() => {
                setLocalSearch('');
                onSearchChange('');
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-content-muted hover:text-white transition-colors"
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
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {/* Automation Score Range Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-content-secondary">Min Automation</label>
            <span className="rounded bg-gray-800 px-2 py-0.5 font-mono text-xs font-bold text-red-400">
              {minAutomation.toFixed(2)}
            </span>
          </div>
          <div className="relative">
            <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 overflow-hidden rounded-full bg-gray-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500"
                style={{ width: `${minAutomation * 100}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={minAutomation}
              onChange={(e) => onMinAutomationChange(parseFloat(e.target.value))}
              className={clsx(
                'relative z-10 h-1.5 w-full cursor-pointer appearance-none bg-transparent',
                sliderThumbColor(minAutomation)
              )}
            />
          </div>
          <div className="flex justify-between text-[10px] text-content-muted">
            <span>0.00</span>
            <span>0.50</span>
            <span>1.00</span>
          </div>
        </div>

        {/* Coordination Score Range Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-content-secondary">Min Coordination</label>
            <span className="rounded bg-gray-800 px-2 py-0.5 font-mono text-xs font-bold text-accent">
              {minCoordination.toFixed(2)}
            </span>
          </div>
          <div className="relative">
            <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 overflow-hidden rounded-full bg-gray-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500"
                style={{ width: `${minCoordination * 100}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={minCoordination}
              onChange={(e) => onMinCoordinationChange(parseFloat(e.target.value))}
              className={clsx(
                'relative z-10 h-1.5 w-full cursor-pointer appearance-none bg-transparent',
                sliderThumbColor(minCoordination)
              )}
            />
          </div>
          <div className="flex justify-between text-[10px] text-content-muted">
            <span>0.00</span>
            <span>0.50</span>
            <span>1.00</span>
          </div>
        </div>

        {/* Platform Chips */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-content-secondary">Platform</label>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => onPlatformChange('')}
              className={clsx(
                'rounded-full px-2.5 py-1 text-xs font-medium transition-all',
                platform === ''
                  ? 'bg-cyan-600/30 text-cyan-300 ring-1 ring-cyan-500/50'
                  : 'bg-gray-800 text-content-secondary hover:bg-gray-700 hover:text-white'
              )}
            >
              All
            </button>
            {PLATFORMS.map((p) => {
              const badge = PLATFORM_BADGES[p] ?? {
                bg: 'bg-gray-800',
                text: 'text-content',
                dot: 'bg-gray-500',
              };
              const isActive = platform === p;
              return (
                <button
                  key={p}
                  onClick={() => onPlatformChange(isActive ? '' : p)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all',
                    isActive
                      ? `${badge.bg} ${badge.text} ring-1 ring-current/30`
                      : 'bg-gray-800 text-content-secondary hover:bg-gray-700 hover:text-white'
                  )}
                >
                  <span
                    className={clsx(
                      'inline-block h-1.5 w-1.5 rounded-full',
                      isActive ? badge.dot : 'bg-gray-600'
                    )}
                  />
                  {formatPlatformLabel(p)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sort Dropdown + Order Toggle */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-content-secondary">Sort By</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <select
                aria-label="Sort accounts"
                value={sort}
                onChange={(e) => onSortChange(e.target.value)}
                className="w-full appearance-none rounded-lg border border-border bg-gray-800/80 px-3 py-2 pr-8 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2">
                <svg
                  className="h-4 w-4 text-content-muted"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOrderChange(order === 'desc' ? 'asc' : 'desc')}
              className="flex items-center gap-1 rounded-lg border border-border bg-gray-800/80 px-3 py-2 text-xs font-medium text-content transition-colors hover:border-gray-600 hover:text-white"
              title={
                order === 'desc'
                  ? 'Descending — click for ascending'
                  : 'Ascending — click for descending'
              }
            >
              {order === 'desc' ? (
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
                    d="M19 14l-7 7m0 0l-7-7m7 7V3"
                  />
                </svg>
              ) : (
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
                    d="M5 10l7-7m0 0l7 7m-7-7v18"
                  />
                </svg>
              )}
              {order === 'desc' ? 'DESC' : 'ASC'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
