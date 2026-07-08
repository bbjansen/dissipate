'use client';

import type { EdgeType } from '@/features/network/network.constants';
import { EDGE_LABEL_MAP } from '@/features/network/network.constants';
import type { CampaignFilters } from './campaign-filter-context';
import type { CampaignState } from './campaign.types';
import { formatPlatformLabel, formatStateLabel } from './campaign-list-filters.constants';

export interface ActiveFilterChip {
  key: string;
  label: string;
}

export function buildActiveChips(filters: CampaignFilters): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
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
  if (filters.confidence_min > 0 || filters.confidence_max < 1) {
    chips.push({
      key: 'confidence_range',
      label: `Confidence: ${Math.round(filters.confidence_min * 100)}%-${Math.round(filters.confidence_max * 100)}%`,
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
}

interface CampaignFilterChipsProps {
  chips: ActiveFilterChip[];
  onRemove: (key: string) => void;
}

export function CampaignFilterChips({ chips, onRemove }: CampaignFilterChipsProps) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300"
        >
          {chip.label}
          <button
            onClick={() => onRemove(chip.key)}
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
  );
}
