'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useAuditLog } from './hooks/use-audit-log';
import { AuditFilterContext, type AuditFilterContextValue } from './audit-filter.context';
import { AUDIT_PAGE_LIMIT } from './audit-filter.constants';
import { dateRangeToISO, formatAction } from './audit-format.util';

export function AuditFilterProvider({ children }: { children: ReactNode }) {
  const [action, setActionRaw] = useState('');
  const [resource_type, setResourceTypeRaw] = useState('');
  const [dateRange, setDateRangeRaw] = useState('24h');
  const [actorSearch, setActorSearchRaw] = useState('');
  const [page, setPage] = useState(1);

  const setAction = useCallback((v: string) => {
    setActionRaw(v);
    setPage(1);
  }, []);
  const setResourceType = useCallback((v: string) => {
    setResourceTypeRaw(v);
    setPage(1);
  }, []);
  const setDateRange = useCallback((v: string) => {
    setDateRangeRaw(v);
    setPage(1);
  }, []);
  const setActorSearch = useCallback((v: string) => {
    setActorSearchRaw(v);
    setPage(1);
  }, []);

  const queryParams = useMemo(
    () => ({
      page,
      limit: AUDIT_PAGE_LIMIT,
      action: action || undefined,
      resource_type: resource_type || undefined,
      from: dateRangeToISO(dateRange),
      actor_id: actorSearch || undefined,
    }),
    [page, action, resource_type, dateRange, actorSearch]
  );

  const todayParams = useMemo(
    () => ({
      page: 1,
      limit: 1,
      // eslint-disable-next-line react-hooks/purity -- "today" window is intentionally computed once at provider mount
      from: new Date(Date.now() - 86_400_000).toISOString(),
    }),
    []
  );

  const { data, isLoading } = useAuditLog(queryParams);
  const { data: todayData } = useAuditLog(todayParams);

  const entries = useMemo(() => data?.items ?? [], [data?.items]);
  const totalPages = data?.totalPages ?? 0;
  const todayTotal = todayData?.total;

  const mostCommonAction = useMemo(() => {
    if (!entries.length) return null;
    const counts: Record<string, number> = {};
    for (const entry of entries) {
      counts[entry.action] = (counts[entry.action] || 0) + 1;
    }
    let best = '';
    let bestCount = 0;
    for (const [a, count] of Object.entries(counts)) {
      if (count > bestCount) {
        best = a;
        bestCount = count;
      }
    }
    return best ? formatAction(best) : null;
  }, [entries]);

  const value = useMemo<AuditFilterContextValue>(
    () => ({
      action,
      resource_type,
      dateRange,
      actorSearch,
      page,
      setAction,
      setResourceType,
      setDateRange,
      setActorSearch,
      setPage,
      data,
      entries,
      todayTotal,
      totalPages,
      isLoading,
      mostCommonAction,
    }),
    [
      action,
      resource_type,
      dateRange,
      actorSearch,
      page,
      setAction,
      setResourceType,
      setDateRange,
      setActorSearch,
      data,
      entries,
      todayTotal,
      totalPages,
      isLoading,
      mostCommonAction,
    ]
  );

  return <AuditFilterContext.Provider value={value}>{children}</AuditFilterContext.Provider>;
}
