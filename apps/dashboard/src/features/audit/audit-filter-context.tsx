'use client';

// Barrel for the audit-filter triple. The original 339-LOC file split into:
//   - audit-filter.context.ts   (context, types)
//   - audit-filter.provider.tsx (provider component)
//   - use-audit-filters.hook.ts (useContext hook)
//   - audit-filter.constants.ts (option lists)
//   - audit-format.util.ts      (date/action formatters)
//   - audit-action-colors.util.ts (dot/hex/badge color helpers)

export { AuditFilterContext } from './audit-filter.context';
export type {
  AuditFilterState,
  AuditFilterActions,
  AuditDataState,
  AuditFilterContextValue,
} from './audit-filter.context';
export { AuditFilterProvider } from './audit-filter.provider';
export { useAuditFilters } from './use-audit-filters.hook';

export {
  ACTION_OPTIONS,
  RESOURCE_TYPE_OPTIONS,
  DATE_RANGE_OPTIONS,
} from './audit-filter.constants';
export { dateRangeToISO, formatTimestamp, formatAction } from './audit-format.util';
export { actionDotColor, actionHexColor, actionBadgeClasses } from './audit-action-colors.util';
