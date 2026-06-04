'use client';

import { useContext } from 'react';
import { AuditFilterContext, type AuditFilterContextValue } from './audit-filter.context';

export function useAuditFilters(): AuditFilterContextValue {
  const ctx = useContext(AuditFilterContext);
  if (!ctx) throw new Error('useAuditFilters must be used inside <AuditFilterProvider>');
  return ctx;
}
