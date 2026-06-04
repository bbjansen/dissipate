/* eslint-disable @typescript-eslint/no-explicit-any, jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useEffect, useMemo, useRef, useCallback, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { CampaignListItemDto } from '@/features/campaigns/campaign.types';
import type { AccountListResponse } from '@/features/accounts/account.types';
import type { AlertsResponse } from '@/features/alerts/hooks/use-alerts';

interface SearchResult {
  id: string;
  label: string;
  sublabel?: string;
  category: 'campaign' | 'account' | 'alert';
  href: string;
}

const CATEGORY_META: Record<SearchResult['category'], { title: string; icon: string }> = {
  campaign: {
    title: 'Campaigns',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
  },
  account: {
    title: 'Accounts',
    icon: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
  },
  alert: {
    title: 'Alerts',
    icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  },
};

function gatherCachedResults(queryClient: ReturnType<typeof useQueryClient>): SearchResult[] {
  const results: SearchResult[] = [];

  // Campaigns from cache
  const campaignEntries = queryClient.getQueriesData<CampaignListItemDto[]>({
    queryKey: ['campaigns'],
  });
  for (const [, data] of campaignEntries) {
    if (!Array.isArray(data)) continue;
    for (const c of data) {
      results.push({
        id: `campaign-${c.campaign_id}`,
        label: c.name ?? `Campaign ${c.slug}`,
        sublabel: `${c.status} - ${c.platforms.join(', ')}`,
        category: 'campaign',
        href: `/campaigns/${c.campaign_id}`,
      });
    }
  }

  // Accounts from cache
  const accountEntries = queryClient.getQueriesData<AccountListResponse>({
    queryKey: ['accounts'],
  });
  for (const [, data] of accountEntries) {
    if (!data?.items) continue;
    for (const a of data.items) {
      results.push({
        id: `account-${a.id}`,
        label: a.pseudonym ?? a.platform_author_id,
        sublabel: `${a.platform} - auto: ${(a.automation_score ?? 0).toFixed(2)}, coord: ${(a.coordination_score ?? 0).toFixed(2)}`,
        category: 'account',
        href: `/accounts/${a.platform_author_id}`,
      });
    }
  }

  // Alerts from cache
  const alertEntries = queryClient.getQueriesData<AlertsResponse>({ queryKey: ['alerts'] });
  for (const [, data] of alertEntries) {
    if (!data?.items) continue;
    for (const al of data.items) {
      results.push({
        id: `alert-${al.alert_id}`,
        label: al.title,
        sublabel: `${al.severity} - ${al.type.replace(/_/g, ' ')}`,
        category: 'alert',
        href: `/alerts/${al.alert_id}`,
      });
    }
  }

  return results;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const queryClient = useQueryClient();

  // Keyboard shortcut listener
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Focus input on open
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const allResults = useMemo(() => {
    if (!open) return [];
    return gatherCachedResults(queryClient);
  }, [open, queryClient]);

  const hasCache = allResults.length > 0;

  const filtered = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return allResults.filter(
      (r) => r.label.toLowerCase().includes(q) || (r.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [query, allResults]);

  const grouped = useMemo(() => {
    const groups: Record<string, SearchResult[]> = {};
    for (const r of filtered) {
      if (!groups[r.category]) groups[r.category] = [];
      groups[r.category].push(r);
    }
    return groups;
  }, [filtered]);

  const flatResults = useMemo(() => {
    const flat: SearchResult[] = [];
    for (const cat of ['campaign', 'account', 'alert'] as const) {
      if (grouped[cat]) flat.push(...grouped[cat]);
    }
    return flat;
  }, [grouped]);

  const navigate = useCallback(
    (result: SearchResult) => {
      router.push(result.href as any);
      setOpen(false);
    },
    [router]
  );

  // Keyboard navigation inside the palette
  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, flatResults.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && flatResults[activeIndex]) {
        e.preventDefault();
        navigate(flatResults[activeIndex]);
      }
    },
    [flatResults, activeIndex, navigate]
  );

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] animate-in fade-in duration-150"
      onClick={() => setOpen(false)}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative w-full max-w-lg rounded-xl border border-border bg-surface-secondary shadow-2xl shadow-black/50 animate-in slide-in-from-top-4 fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <svg
            className="h-5 w-5 shrink-0 text-content-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
            />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search campaigns, accounts, alerts..."
            className="flex-1 bg-transparent text-xs text-content placeholder-content-muted outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-surface-card-hover px-1.5 py-0.5 text-[10px] font-mono text-content-muted">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-80 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-content-muted">
                {hasCache
                  ? 'Type to search across campaigns, accounts, and alerts...'
                  : 'Type to search... Navigate to pages first to populate results cache.'}
              </p>
              <p className="mt-2 text-xs text-content-muted">
                Press{' '}
                <kbd className="rounded border border-border bg-surface-card-hover px-1 py-0.5 text-[10px] font-mono">
                  Esc
                </kbd>{' '}
                to close
              </p>
            </div>
          ) : flatResults.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-content-muted">No results for &quot;{query}&quot;</p>
            </div>
          ) : (
            (['campaign', 'account', 'alert'] as const).map((cat) => {
              const items = grouped[cat];
              if (!items || items.length === 0) return null;
              const meta = CATEGORY_META[cat];
              return (
                <Fragment key={cat}>
                  <div className="flex items-center gap-2 px-3 pt-3 pb-1">
                    <svg
                      className="h-3.5 w-3.5 text-content-muted"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d={meta.icon} />
                    </svg>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                      {meta.title}
                    </span>
                  </div>
                  {items.map((result) => {
                    const globalIdx = flatResults.indexOf(result);
                    const isActive = globalIdx === activeIndex;
                    return (
                      <button
                        key={result.id}
                        data-active={isActive}
                        onClick={() => navigate(result)}
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          isActive
                            ? 'bg-surface-card-hover text-content'
                            : 'text-content hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{result.label}</p>
                          {result.sublabel && (
                            <p className="truncate text-xs text-content-muted">{result.sublabel}</p>
                          )}
                        </div>
                        {isActive && (
                          <svg
                            className="h-4 w-4 shrink-0 text-content-muted"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                            />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </Fragment>
              );
            })
          )}
        </div>

        {/* Footer */}
        {flatResults.length > 0 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[10px] text-content-muted">
            <span>
              {flatResults.length} result{flatResults.length !== 1 ? 's' : ''}
            </span>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-border bg-surface-card-hover px-1 py-0.5 font-mono">
                  &#8593;&#8595;
                </kbd>
                navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-border bg-surface-card-hover px-1 py-0.5 font-mono">
                  &#9166;
                </kbd>
                select
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
