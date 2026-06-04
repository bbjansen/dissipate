'use client';

import { createContext } from 'react';
import type { Alert, useAcknowledgeAlert, useDismissAlert } from './hooks/use-alerts';
import type { FilterState } from './alert-filters';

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

export type AlertFilterContextValue = AlertFilterActions & AlertDataState;

export const AlertFilterContext = createContext<AlertFilterContextValue | null>(null);

export const ALERT_DEFAULT_FILTERS: FilterState = {
  severities: [],
  type: '',
  dateRange: '24h',
  page: 1,
  search: '',
};

export const ALERT_PAGE_LIMIT = 20;

export function alertDateRangeToSince(range: string): string | undefined {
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
