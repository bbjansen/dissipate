'use client';

import { useContext } from 'react';
import { AlertFilterContext, type AlertFilterContextValue } from './alert-filter.context';

export function useAlertFilters(): AlertFilterContextValue {
  const ctx = useContext(AlertFilterContext);
  if (!ctx) throw new Error('useAlertFilters must be used inside <AlertFilterProvider>');
  return ctx;
}
