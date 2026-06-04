'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/use-socket.hook';
import { useAuth } from '@/shared/hooks/use-auth.hook';
import { useAcknowledgeAlert, useAlerts, useDismissAlert } from './hooks/use-alerts';
import type { FilterState } from './alert-filters';
import {
  ALERT_DEFAULT_FILTERS,
  ALERT_PAGE_LIMIT,
  AlertFilterContext,
  alertDateRangeToSince,
  type AlertFilterContextValue,
} from './alert-filter.context';

export function AlertFilterProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<FilterState>(ALERT_DEFAULT_FILTERS);

  const queryParams = useMemo(
    () => ({
      page: filters.page,
      limit: ALERT_PAGE_LIMIT,
      severity: filters.severities.length === 1 ? filters.severities[0] : undefined,
      type: filters.type || undefined,
      since: alertDateRangeToSince(filters.dateRange),
    }),
    [filters]
  );

  const { data, isLoading, dataUpdatedAt } = useAlerts(queryParams);
  const acknowledge = useAcknowledgeAlert();
  const dismiss = useDismissAlert();

  const queryClient = useQueryClient();
  useSocketRoom('alerts:all');

  const handleNewAlert = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
  }, [queryClient]);

  useSocketEvent('new_alert', handleNewAlert);

  const { data: user } = useAuth();
  const canManageAlerts = !!(user && ['analyst', 'guardian', 'staff'].includes(user.role));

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
    setFilters(ALERT_DEFAULT_FILTERS);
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
