/* eslint-disable max-lines, react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useCallback, useState, useMemo } from 'react';
import { useCampaignList } from './campaign-list-view.hook';
import { CampaignListFilters } from './campaign-list-filters';
import { CampaignListRow } from './campaign-list-row';
import { useBookmarks } from '@/shared/hooks/use-bookmarks.hook';
import { useToast } from '@/shared/components/toast-provider';
import { exportToCsv } from '@/shared/utils/export';
import { useAuthStore } from '@/shared/stores/auth.store';

export default function CampaignListView() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { campaigns, isLoading, isError } = useCampaignList();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
  const { bookmarks, toggleBookmark, isBookmarked } = useBookmarks();
  const { toast } = useToast();

  const visibleCampaigns = useMemo(() => {
    if (!showBookmarkedOnly) return campaigns;
    return campaigns.filter((c) => isBookmarked(c.campaign_id));
  }, [campaigns, showBookmarkedOnly, bookmarks]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (prev.size === visibleCampaigns.length && visibleCampaigns.length > 0) {
        return new Set();
      }
      return new Set(visibleCampaigns.map((c) => c.campaign_id));
    });
  }, [visibleCampaigns]);

  const handleArchiveSelected = useCallback(() => {
    const ids = Array.from(selectedIds);
    console.log('Archive campaigns:', ids);
    setSelectedIds(new Set());
  }, [selectedIds]);

  const handleExportSelected = useCallback(() => {
    const selected = campaigns.filter((c) => selectedIds.has(c.campaign_id));
    const headers = [
      'Name',
      'Slug',
      'Status',
      'Coordination Score',
      'Platforms',
      'Accounts',
      'Observations',
      'First Activity',
      'Last Activity',
    ];
    const rows = selected.map((c) => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ]);
    exportToCsv('campaigns-selected.csv', headers, rows);
    toast('CSV exported', 'success');
    setSelectedIds(new Set());
  }, [selectedIds, campaigns, toast]);

  const handleExport = useCallback(() => {
    const headers = [
      'Name',
      'Slug',
      'Status',
      'Coordination Score',
      'Platforms',
      'Accounts',
      'Observations',
      'First Activity',
      'Last Activity',
    ];
    const rows = campaigns.map((c) => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ]);
    exportToCsv('campaigns.csv', headers, rows);
    toast('CSV exported', 'success');
  }, [campaigns, toast]);

  if (isLoading) {
    return (
      <div data-testid="campaigns-loading" className="space-y-3 p-6">
        {/* Skeleton header */}
        <div className="flex items-center justify-between">
          <div className="h-7 w-40 animate-pulse rounded bg-gray-800" />
          <div className="h-5 w-24 animate-pulse rounded bg-gray-800" />
        </div>
        {/* Skeleton filters */}
        <div className="h-28 animate-pulse rounded-lg bg-gray-800/50" />
        {/* Skeleton rows */}
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse items-center gap-4 rounded-lg border-l-4 border-l-gray-700 bg-surface-card px-4 py-4"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex-1 space-y-2">
              <div className="h-4 w-48 rounded bg-gray-800" />
              <div className="h-3 w-72 rounded bg-gray-800/60" />
            </div>
            <div className="h-6 w-16 rounded bg-gray-800" />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg
            className="h-8 w-8 text-red-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
            />
          </svg>
        </div>
        <p className="text-xs font-medium text-content">Unable to load campaigns</p>
        <p className="mt-1 text-xs text-content-secondary">
          There was a problem fetching campaign data. Please check your connection and try again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 rounded-md border border-border px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-content">Campaigns</h1>
          <p className="mt-0.5 text-xs text-content-muted">
            {campaigns.length > 0
              ? `${campaigns.length} campaign${campaigns.length !== 1 ? 's' : ''} detected`
              : 'Monitoring for coordinated inauthentic behavior'}
          </p>
        </div>
        {campaigns.length > 0 && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 text-xs text-content-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                High threat
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Medium
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                Low
              </span>
            </div>
            <button
              onClick={handleExport}
              disabled={!isAuthenticated}
              title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
              className={`flex items-center gap-1.5 rounded-lg border border-border bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-content transition-colors ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'hover:border-gray-600 hover:bg-gray-700 hover:text-white'}`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
                />
              </svg>
              Export
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <CampaignListFilters />

      {/* Bookmarked filter toggle */}
      {campaigns.length > 0 && (
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (isAuthenticated) setShowBookmarkedOnly((prev) => !prev);
            }}
            disabled={!isAuthenticated}
            title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              !isAuthenticated
                ? 'opacity-50 cursor-not-allowed border-border bg-gray-800/60 text-content-secondary'
                : showBookmarkedOnly
                  ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                  : 'border-border bg-gray-800/60 text-content-secondary hover:border-gray-600 hover:text-white'
            }`}
          >
            <svg
              className="h-3.5 w-3.5"
              fill={showBookmarkedOnly ? 'currentColor' : 'none'}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={showBookmarkedOnly ? 0 : 1.5}
            >
              {showBookmarkedOnly ? (
                <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                />
              )}
            </svg>
            Bookmarked{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
          </button>
        </div>
      )}

      {/* Campaign list */}
      {visibleCampaigns.length === 0 ? (
        showBookmarkedOnly ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-8 py-12 text-center">
            <svg
              className="mb-3 h-8 w-8 text-content-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
              />
            </svg>
            <p className="text-xs font-medium text-content-secondary">No bookmarked campaigns</p>
            <p className="mt-1 text-xs text-content-muted">
              Click the star icon on a campaign to bookmark it.
            </p>
          </div>
        ) : (
          <EmptyState />
        )
      ) : (
        <div className="space-y-2">
          {/* Select all header */}
          <div className="flex items-center gap-3 px-4 py-2 text-xs text-content-muted">
            <input
              type="checkbox"
              aria-label="Select all campaigns"
              checked={selectedIds.size === visibleCampaigns.length && visibleCampaigns.length > 0}
              ref={(el) => {
                if (el)
                  el.indeterminate =
                    selectedIds.size > 0 && selectedIds.size < visibleCampaigns.length;
              }}
              onChange={toggleSelectAll}
              disabled={!isAuthenticated}
              title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
              className={`h-4 w-4 shrink-0 rounded border-gray-600 bg-gray-800 text-cyan-500 accent-cyan-500 focus:ring-cyan-500/50 focus:ring-offset-0 ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            />
            <span className="font-medium">
              {selectedIds.size > 0
                ? `${selectedIds.size} of ${visibleCampaigns.length} selected`
                : `${visibleCampaigns.length} campaign${visibleCampaigns.length !== 1 ? 's' : ''}`}
            </span>
          </div>

          {visibleCampaigns.map((c) => (
            <CampaignListRow
              key={c.campaign_id}
              campaign={c}
              selected={selectedIds.has(c.campaign_id)}
              onToggleSelect={isAuthenticated ? toggleSelect : undefined}
              bulkMode={isAuthenticated && selectedIds.size > 0}
              bookmarked={isBookmarked(c.campaign_id)}
              onToggleBookmark={
                isAuthenticated
                  ? (cid: string) => {
                      const was = isBookmarked(cid);
                      toggleBookmark(cid);
                      toast(was ? 'Bookmark removed' : 'Campaign bookmarked', 'success');
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Floating action bar */}
      {isAuthenticated && selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-gray-800 px-5 py-3 shadow-2xl shadow-black/40">
          <span className="flex items-center gap-2 text-xs font-medium text-content">
            <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-cyan-500/20 px-2 text-xs font-bold tabular-nums text-accent">
              {selectedIds.size}
            </span>
            selected
          </span>
          <span className="h-5 w-px bg-gray-700" />
          <button
            onClick={handleArchiveSelected}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-gray-800 px-3 py-1.5 text-xs font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0l-3-3m3 3l3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
              />
            </svg>
            Archive selected
          </button>
          <button
            onClick={handleExportSelected}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-gray-800 px-3 py-1.5 text-xs font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
              />
            </svg>
            Export selected
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="rounded-md p-1.5 text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
            aria-label="Clear selection"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-8 py-16 text-center">
      <div className="mb-4 rounded-full bg-gray-800/50 p-5">
        <svg
          className="h-10 w-10 text-content-muted"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
          />
        </svg>
      </div>
      <p className="text-xs font-medium text-content">No campaigns detected</p>
      <p className="mt-2 max-w-sm text-xs text-content-muted">
        The detection engine is actively monitoring for coordinated inauthentic behavior across
        connected platforms. Campaigns will appear here when suspicious coordination patterns are
        identified.
      </p>
      <div className="mt-6 flex items-center gap-2 text-xs text-content-muted">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-500" />
        </span>
        Detection engine active
      </div>
    </div>
  );
}
