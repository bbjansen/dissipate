'use client';

import { SaveViewButton } from '@/shared/components/save-view-button';

interface CampaignFilterToolbarProps {
  expanded: boolean;
  activeFilterCount: number;
  hasActiveFilters: boolean;
  onToggleExpanded: () => void;
  onClearAll: () => void;
  getFilters: () => Record<string, string>;
}

export function CampaignFilterToolbar({
  expanded,
  activeFilterCount,
  hasActiveFilters,
  onToggleExpanded,
  onClearAll,
  getFilters,
}: CampaignFilterToolbarProps) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={onToggleExpanded}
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
          onClick={onClearAll}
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
  );
}
