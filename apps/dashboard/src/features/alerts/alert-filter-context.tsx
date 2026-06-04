'use client';

// Barrel for the alert-filter triple. The original 166-LOC file split into:
//   - alert-filter.context.ts    (context, types, defaults, helpers)
//   - alert-filter.provider.tsx  (provider component)
//   - use-alert-filters.hook.ts  (useContext hook)

export {
  AlertFilterContext,
  ALERT_DEFAULT_FILTERS,
  ALERT_PAGE_LIMIT,
  alertDateRangeToSince,
} from './alert-filter.context';
export type {
  AlertFilterActions,
  AlertDataState,
  AlertFilterContextValue,
} from './alert-filter.context';
export { AlertFilterProvider } from './alert-filter.provider';
export { useAlertFilters } from './use-alert-filters.hook';
