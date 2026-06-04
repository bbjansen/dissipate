/* eslint-disable max-lines, react-hooks/exhaustive-deps, react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react';
import { useAuditLog, type AuditEntry, type AuditLogResponse } from './hooks/use-audit-log';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const LIMIT = 25;

export const ACTION_OPTIONS = [
  { value: '', label: 'All Actions' },
  // Auth
  { value: 'login', label: 'Login' },
  { value: 'logout', label: 'Logout' },
  // Campaigns
  { value: 'campaign.confirm', label: 'Campaign Confirm' },
  { value: 'campaign.dispute', label: 'Campaign Dispute' },
  { value: 'campaign.retract', label: 'Campaign Retract' },
  { value: 'campaign.open', label: 'Campaign Open' },
  { value: 'campaign.detected', label: 'Campaign Detected' },
  // Alerts
  { value: 'alert.acknowledge', label: 'Alert Acknowledge' },
  { value: 'alert.dismiss', label: 'Alert Dismiss' },
  // Accounts
  { value: 'account.view', label: 'Account View' },
  // Reports & Exports
  { value: 'report.generate', label: 'Report Generate' },
  { value: 'export.csv', label: 'Export CSV' },
  // Observations
  { value: 'observation.flag', label: 'Observation Flag' },
  { value: 'observation.batch_ingested', label: 'Observation Batch Ingested' },
  // System & Config
  { value: 'config_update', label: 'Config Update' },
  { value: 'system.started', label: 'System Started' },
  // Pipeline
  { value: 'pipeline.enrichment_milestone', label: 'Pipeline Enrichment Milestone' },
  // LLM FinOps
  { value: 'llm.circuit_opened', label: 'LLM Circuit Opened' },
  { value: 'llm.circuit_closed', label: 'LLM Circuit Closed' },
  { value: 'llm.provider_exhausted', label: 'LLM Providers Exhausted' },
];

export const RESOURCE_TYPE_OPTIONS = [
  { value: '', label: 'All Resources' },
  { value: 'campaign', label: 'Campaign' },
  { value: 'account', label: 'Account' },
  { value: 'alert', label: 'Alert' },
  { value: 'observation', label: 'Observation' },
  { value: 'entity', label: 'Entity' },
  { value: 'report', label: 'Report' },
  { value: 'session', label: 'Session' },
  { value: 'api', label: 'API' },
  { value: 'config', label: 'Config' },
  { value: 'llm_provider', label: 'LLM Provider' },
];

export const DATE_RANGE_OPTIONS = [
  { value: '', label: 'All Time' },
  { value: '1h', label: 'Last Hour' },
  { value: '24h', label: 'Last 24 Hours' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function dateRangeToISO(range: string): string | undefined {
  const now = Date.now();
  switch (range) {
    case '1h':
      return new Date(now - 3_600_000).toISOString();
    case '24h':
      return new Date(now - 86_400_000).toISOString();
    case '7d':
      return new Date(now - 604_800_000).toISOString();
    case '30d':
      return new Date(now - 2_592_000_000).toISOString();
    default:
      return undefined;
  }
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function actionDotColor(action: string): string {
  if (action.includes('confirm')) return 'bg-emerald-400';
  if (action.includes('dispute')) return 'bg-amber-400';
  if (action.includes('retract')) return 'bg-red-400';
  if (action.includes('detected')) return 'bg-sky-400';
  if (action.includes('login')) return 'bg-cyan-400';
  if (action.includes('logout')) return 'bg-slate-400';
  if (action.includes('export')) return 'bg-gray-400';
  if (action.includes('acknowledge')) return 'bg-blue-400';
  if (action.includes('dismiss')) return 'bg-orange-400';
  if (action.includes('open')) return 'bg-indigo-400';
  if (action.includes('batch_ingested')) return 'bg-violet-400';
  if (action === 'config_update') return 'bg-yellow-400';
  if (action === 'system.started') return 'bg-teal-400';
  if (action.includes('enrichment_milestone')) return 'bg-pink-400';
  if (action.includes('flag')) return 'bg-rose-400';
  if (action.includes('generate')) return 'bg-purple-400';
  if (action.includes('circuit_opened') || action.includes('provider_exhausted'))
    return 'bg-red-400';
  if (action.includes('circuit_closed')) return 'bg-emerald-400';
  return 'bg-gray-400';
}

/** Hex color for recharts bar fills keyed by action keyword */
export function actionHexColor(action: string): string {
  if (action.includes('confirm')) return '#34d399';
  if (action.includes('dispute')) return '#fbbf24';
  if (action.includes('retract')) return '#f87171';
  if (action.includes('detected')) return '#38bdf8';
  if (action.includes('login')) return '#22d3ee';
  if (action.includes('logout')) return '#94a3b8';
  if (action.includes('export')) return '#9ca3af';
  if (action.includes('acknowledge')) return '#60a5fa';
  if (action.includes('dismiss')) return '#fb923c';
  if (action.includes('open')) return '#818cf8';
  if (action.includes('batch_ingested')) return '#a78bfa';
  if (action === 'config_update') return '#facc15';
  if (action === 'system.started') return '#2dd4bf';
  if (action.includes('enrichment_milestone')) return '#f472b6';
  if (action.includes('flag')) return '#fb7185';
  if (action.includes('generate')) return '#c084fc';
  if (action.includes('circuit_opened') || action.includes('provider_exhausted')) return '#f87171';
  if (action.includes('circuit_closed')) return '#34d399';
  return '#9ca3af';
}

export function actionBadgeClasses(action: string): string {
  if (action.includes('confirm'))
    return 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30';
  if (action.includes('dispute')) return 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30';
  if (action.includes('retract')) return 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30';
  if (action.includes('detected')) return 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30';
  if (action.includes('login')) return 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30';
  if (action.includes('logout')) return 'bg-slate-500/15 text-slate-400 ring-1 ring-slate-500/30';
  if (action.includes('export'))
    return 'bg-gray-500/15 text-[var(--text-secondary)] ring-1 ring-gray-500/30';
  if (action.includes('acknowledge')) return 'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30';
  if (action.includes('dismiss'))
    return 'bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30';
  if (action.includes('open')) return 'bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30';
  if (action.includes('batch_ingested'))
    return 'bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30';
  if (action === 'config_update')
    return 'bg-yellow-500/15 text-yellow-400 ring-1 ring-yellow-500/30';
  if (action === 'system.started') return 'bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/30';
  if (action.includes('enrichment_milestone'))
    return 'bg-pink-500/15 text-pink-400 ring-1 ring-pink-500/30';
  if (action.includes('flag')) return 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30';
  if (action.includes('generate'))
    return 'bg-purple-500/15 text-purple-400 ring-1 ring-purple-500/30';
  if (action.includes('circuit_opened') || action.includes('provider_exhausted'))
    return 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30';
  if (action.includes('circuit_closed'))
    return 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30';
  return 'bg-gray-500/15 text-[var(--text-secondary)] ring-1 ring-gray-500/30';
}

export function formatAction(action: string): string {
  return action
    .split('.')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');
}

// ---------------------------------------------------------------------------
// Filter state shape
// ---------------------------------------------------------------------------

export interface AuditFilterState {
  action: string;
  resource_type: string;
  dateRange: string;
  actorSearch: string;
  page: number;
}

export interface AuditFilterActions {
  setAction: (v: string) => void;
  setResourceType: (v: string) => void;
  setDateRange: (v: string) => void;
  setActorSearch: (v: string) => void;
  setPage: (v: number) => void;
}

export interface AuditDataState {
  data: AuditLogResponse | undefined;
  entries: AuditEntry[];
  todayTotal: number | undefined;
  totalPages: number;
  isLoading: boolean;
  mostCommonAction: string | null;
}

type AuditFilterContextValue = AuditFilterState & AuditFilterActions & AuditDataState;

export const AuditFilterContext = createContext<AuditFilterContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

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
      limit: LIMIT,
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
      from: new Date(Date.now() - 86_400_000).toISOString(),
    }),
    []
  );

  const { data, isLoading } = useAuditLog(queryParams);
  const { data: todayData } = useAuditLog(todayParams);

  const entries = data?.items ?? [];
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

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAuditFilters(): AuditFilterContextValue {
  const ctx = useContext(AuditFilterContext);
  if (!ctx) throw new Error('useAuditFilters must be used inside <AuditFilterProvider>');
  return ctx;
}
