'use client';

import { useCallback, useMemo, useState } from 'react';
import { useCampaignFilters, type CampaignFilters } from './campaign-filter-context';
import { buildActiveChips, CampaignFilterChips } from './campaign-list-filter-chips';
import {
  ConfidenceRangeFilterGroup,
  CoordinationTypesFilterGroup,
  DateRangeFilterGroup,
  PlatformsFilterGroup,
  ScoreRangeFilterGroup,
  StatusFilterGroup,
} from './campaign-list-filter-groups';
import { CampaignFilterToolbar } from './campaign-list-filter-toolbar';

export function CampaignListFilters() {
  const { filters, resetFilters, setFilter } = useCampaignFilters();
  const setFilters = useCallback(
    (partial: Partial<CampaignFilters>) => {
      for (const [key, value] of Object.entries(partial)) {
        setFilter(key as keyof CampaignFilters, value as CampaignFilters[keyof CampaignFilters]);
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
    if (filters.confidence_min > 0 || filters.confidence_max < 1) count++;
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
        case 'confidence_range':
          setFilters({ confidence_min: 0, confidence_max: 1 });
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

  const activeChips = useMemo(() => buildActiveChips(filters), [filters]);

  const getFilters = useCallback(() => {
    const result: Record<string, string> = {};
    if (filters.status) result.status = filters.status;
    if (filters.platforms.length > 0) result.platforms = filters.platforms.join(',');
    if (filters.coordination_score_min > 0)
      result.score_min = String(filters.coordination_score_min);
    if (filters.coordination_score_max < 1)
      result.score_max = String(filters.coordination_score_max);
    if (filters.confidence_min > 0) result.confidence_min = String(filters.confidence_min);
    if (filters.confidence_max < 1) result.confidence_max = String(filters.confidence_max);
    if (filters.date_from) result.date_from = filters.date_from;
    if (filters.date_to) result.date_to = filters.date_to;
    if (filters.coordination_types.length > 0)
      result.coordination_types = filters.coordination_types.join(',');
    return result;
  }, [filters]);

  return (
    <div className="space-y-3">
      <CampaignFilterToolbar
        expanded={expanded}
        activeFilterCount={activeFilterCount}
        hasActiveFilters={hasActiveFilters}
        onToggleExpanded={() => setExpanded((prev) => !prev)}
        onClearAll={resetFilters}
        getFilters={getFilters}
      />

      <CampaignFilterChips chips={activeChips} onRemove={removeFilter} />

      {expanded && (
        <div className="space-y-5 rounded-lg bg-white/[0.02] p-5 animate-in fade-in slide-in-from-top-2 duration-200">
          <StatusFilterGroup status={filters.status} onChange={(s) => setFilters({ status: s })} />
          <PlatformsFilterGroup platforms={filters.platforms} onToggle={togglePlatform} />
          <ScoreRangeFilterGroup
            scoreMin={filters.coordination_score_min}
            scoreMax={filters.coordination_score_max}
            onChange={(low, high) =>
              setFilters({ coordination_score_min: low, coordination_score_max: high })
            }
          />
          <ConfidenceRangeFilterGroup
            confidenceMin={filters.confidence_min}
            confidenceMax={filters.confidence_max}
            onChange={(low, high) => setFilters({ confidence_min: low, confidence_max: high })}
          />
          <DateRangeFilterGroup
            dateFrom={filters.date_from ?? ''}
            dateTo={filters.date_to ?? ''}
            onChange={setFilters}
          />
          <CoordinationTypesFilterGroup
            selected={filters.coordination_types}
            onToggle={toggleCoordinationType}
          />
        </div>
      )}
    </div>
  );
}
