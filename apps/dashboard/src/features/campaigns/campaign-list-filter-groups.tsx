'use client';

import type { CampaignFilters } from './campaign-filter-context';
import type { CampaignState } from './campaign.types';
import {
  formatPlatformLabel,
  formatStateLabel,
  PLATFORM_COLORS,
  PLATFORMS,
  STATE_CHIP_ACTIVE,
  STATE_CHIP_STYLES,
  STATES,
} from './campaign-list-filters.constants';
import { DualRangeSlider } from './campaign-list-filters-dual-range';

interface StatusFilterGroupProps {
  status: string;
  onChange: (status: CampaignState | 'all') => void;
}

export function StatusFilterGroup({ status, onChange }: StatusFilterGroupProps) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">Status</p>
      <div className="flex flex-wrap gap-1.5">
        {STATES.map((state) => {
          const isActive = status === state;
          return (
            <button
              key={state}
              aria-label={`Filter by ${formatStateLabel(state)}`}
              aria-pressed={isActive}
              onClick={() => onChange(isActive ? 'all' : state)}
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
  );
}

interface PlatformsFilterGroupProps {
  platforms: string[];
  onToggle: (platform: string) => void;
}

export function PlatformsFilterGroup({ platforms, onToggle }: PlatformsFilterGroupProps) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">
        Platforms
      </p>
      <div className="flex flex-wrap gap-1.5">
        {PLATFORMS.map((p) => {
          const colors = PLATFORM_COLORS[p] ?? PLATFORM_COLORS.x_twitter;
          const isActive = platforms.includes(p);
          return (
            <button
              key={p}
              aria-label={`Toggle ${formatPlatformLabel(p)} platform filter`}
              aria-pressed={isActive}
              onClick={() => onToggle(p)}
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
  );
}

interface ScoreRangeFilterGroupProps {
  scoreMin: number;
  scoreMax: number;
  onChange: (low: number, high: number) => void;
}

export function ScoreRangeFilterGroup({
  scoreMin,
  scoreMax,
  onChange,
}: ScoreRangeFilterGroupProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wider text-content-muted">
          Coordination Score Range
        </p>
        <span className="font-mono text-xs text-accent">
          {Math.round(scoreMin * 100)}% &ndash; {Math.round(scoreMax * 100)}%
        </span>
      </div>
      <div className="max-w-md">
        <DualRangeSlider
          min={0}
          max={1}
          step={0.05}
          valueMin={scoreMin}
          valueMax={scoreMax}
          onChange={onChange}
          accentColor="bg-cyan-500"
        />
        <div className="mt-1 flex justify-between text-[10px] text-content-muted">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
}

interface DateRangeFilterGroupProps {
  dateFrom: string;
  dateTo: string;
  onChange: (partial: Partial<Pick<CampaignFilters, 'date_from' | 'date_to'>>) => void;
}

export function DateRangeFilterGroup({ dateFrom, dateTo, onChange }: DateRangeFilterGroupProps) {
  return (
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
            value={dateFrom}
            onChange={(e) => onChange({ date_from: e.target.value || '' })}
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
            value={dateTo}
            onChange={(e) => onChange({ date_to: e.target.value || '' })}
            className="rounded-md border border-border bg-gray-800 px-3 py-1.5 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 [color-scheme:dark]"
          />
        </div>
        {(dateFrom || dateTo) && (
          <button
            onClick={() => onChange({ date_from: '', date_to: '' })}
            className="text-xs text-content-muted transition-colors hover:text-white"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

export { CoordinationTypesFilterGroup } from './campaign-list-filter-coordination-types';
export { ConfidenceRangeFilterGroup } from './campaign-list-filter-confidence-range';
