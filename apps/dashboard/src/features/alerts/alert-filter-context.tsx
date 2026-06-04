'use client';

import { createContext, useContext, useState, useMemo, useCallback, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/use-socket.hook';
import { useAlerts, useAcknowledgeAlert, useDismissAlert, type Alert } from './hooks/use-alerts';
import { useAuth } from '@/shared/hooks/use-auth.hook';
import type { FilterState } from './alert-filters';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const LIMIT = 20;

function dateRangeToSince(range: string): string | undefined {
  const now = Date.now();
  switch (range) {
    case '1h':
      return new Date(now - 3_600_000).toISOString();
    case '24h':
      return new Date(now - 86_400_000).toISOString();
    case '7d':
      return new Date(now - 604_800_000).toISOString();
    default:
      return undefined;
  }
}

// ---------------------------------------------------------------------------
// Context shape
// ---------------------------------------------------------------------------

export interface AlertFilterActions {
  setFilters: (filters: FilterState) => void;
  clearFilters: () => void;
}

export interface AlertDataState {
  filters: FilterState;
  displayedAlerts: Alert[];
  isLoading: boolean;
  dataUpdatedAt: number;
  total: number;
  canManageAlerts: boolean;
  acknowledge: ReturnType<typeof useAcknowledgeAlert>;
  dismiss: ReturnType<typeof useDismissAlert>;
}

type AlertFilterContextValue = AlertFilterActions & AlertDataState;

export const AlertFilterContext = createContext<AlertFilterContextValue | null>(null);

// ---------------------------------------------------------------------------
// Default filter state
// ---------------------------------------------------------------------------

const DEFAULT_FILTERS: FilterState = {
  severities: [],
  type: '',
  dateRange: '24h',
  page: 1,
  search: '',
};

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function AlertFilterProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  const queryParams = useMemo(
    () => ({
      page: filters.page,
      limit: LIMIT,
      severity: filters.severities.length === 1 ? filters.severities[0] : undefined,
      type: filters.type || undefined,
      since: dateRangeToSince(filters.dateRange),
    }),
    [filters]
  );

  const { data, isLoading, dataUpdatedAt } = useAlerts(queryParams);
  const acknowledgeResult = useAcknowledgeAlert();
  const dismissResult = useDismissAlert();
  const acknowledge = acknowledgeResult;
  const dismiss = dismissResult;

  // Socket subscription
  const queryClient = useQueryClient();
  useSocketRoom('alerts:all');

  const handleNewAlert = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
  }, [queryClient]);

  useSocketEvent('new_alert', handleNewAlert);

  // Permission check
  const { data: user } = useAuth();
  const canManageAlerts = !!(user && ['analyst', 'guardian', 'staff'].includes(user.role));

  // Client-side filtering for multi-severity and search
  const displayedAlerts = useMemo(() => {
    if (!data) return [];
    let result = data.items;
    if (filters.severities.length > 1) {
      result = result.filter((a) => filters.severities.includes(a.severity));
    }
    if (filters.search.trim()) {
      const term = filters.search.trim().toLowerCase();
      result = result.filter(
        (a) => a.title.toLowerCase().includes(term) || (a.body ?? '').toLowerCase().includes(term)
      );
    }
    return result;
  }, [data, filters.severities, filters.search]);

  const clearFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const total =
    filters.severities.length > 1 || filters.search.trim()
      ? displayedAlerts.length
      : (data?.total ?? 0);

  const value = useMemo<AlertFilterContextValue>(
    () => ({
      filters,
      displayedAlerts,
      isLoading,
      dataUpdatedAt: dataUpdatedAt ?? 0,
      total,
      canManageAlerts,
      acknowledge,
      dismiss,
      setFilters,
      clearFilters,
    }),
    [
      filters,
      displayedAlerts,
      isLoading,
      dataUpdatedAt,
      total,
      canManageAlerts,
      acknowledge,
      dismiss,
      clearFilters,
    ]
  );

  return <AlertFilterContext.Provider value={value}>{children}</AlertFilterContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAlertFilters(): AlertFilterContextValue {
  const ctx = useContext(AlertFilterContext);
  if (!ctx) throw new Error('useAlertFilters must be used inside <AlertFilterProvider>');
  return ctx;
}
