'use client'

import { useState, useMemo, useCallback } from 'react'
import { useAuditLog, type AuditEntry } from '@/features/audit/hooks/useAuditLog'
import { PageHeader } from '@/shared/components/PageHeader'

const LIMIT = 25

const ACTION_OPTIONS = [
  { value: '', label: 'All Actions' },
  { value: 'login', label: 'Login' },
  { value: 'logout', label: 'Logout' },
  { value: 'campaign.confirm', label: 'Campaign Confirm' },
  { value: 'campaign.dispute', label: 'Campaign Dispute' },
  { value: 'campaign.retract', label: 'Campaign Retract' },
  { value: 'campaign.open', label: 'Campaign Open' },
  { value: 'alert.acknowledge', label: 'Alert Acknowledge' },
  { value: 'alert.dismiss', label: 'Alert Dismiss' },
  { value: 'account.view', label: 'Account View' },
  { value: 'report.generate', label: 'Report Generate' },
  { value: 'export.csv', label: 'Export CSV' },
  { value: 'observation.flag', label: 'Observation Flag' },
]

const RESOURCE_TYPE_OPTIONS = [
  { value: '', label: 'All Resources' },
  { value: 'campaign', label: 'Campaign' },
  { value: 'account', label: 'Account' },
  { value: 'alert', label: 'Alert' },
  { value: 'observation', label: 'Observation' },
  { value: 'entity', label: 'Entity' },
  { value: 'report', label: 'Report' },
  { value: 'session', label: 'Session' },
]

const DATE_RANGE_OPTIONS = [
  { value: '', label: 'All Time' },
  { value: '1h', label: 'Last Hour' },
  { value: '24h', label: 'Last 24 Hours' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
]

function dateRangeToISO(range: string): string | undefined {
  const now = Date.now()
  switch (range) {
    case '1h': return new Date(now - 3_600_000).toISOString()
    case '24h': return new Date(now - 86_400_000).toISOString()
    case '7d': return new Date(now - 604_800_000).toISOString()
    case '30d': return new Date(now - 2_592_000_000).toISOString()
    default: return undefined
  }
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function actionBadgeClasses(action: string): string {
  if (action.includes('confirm')) return 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30'
  if (action.includes('dispute')) return 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30'
  if (action.includes('retract')) return 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30'
  if (action.includes('login')) return 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30'
  if (action.includes('logout')) return 'bg-slate-500/15 text-slate-400 ring-1 ring-slate-500/30'
  if (action.includes('export')) return 'bg-gray-500/15 text-gray-400 ring-1 ring-gray-500/30'
  if (action.includes('acknowledge')) return 'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30'
  if (action.includes('dismiss')) return 'bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30'
  if (action.includes('open')) return 'bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30'
  return 'bg-gray-500/15 text-gray-400 ring-1 ring-gray-500/30'
}

function formatAction(action: string): string {
  return action
    .split('.')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ')
}

interface FilterState {
  action: string
  resource_type: string
  dateRange: string
  actorSearch: string
  page: number
}

export default function AuditPage() {
  const [filters, setFilters] = useState<FilterState>({
    action: '',
    resource_type: '',
    dateRange: '24h',
    actorSearch: '',
    page: 1,
  })
  const [expandedRow, setExpandedRow] = useState<string | null>(null)

  const queryParams = useMemo(() => ({
    page: filters.page,
    limit: LIMIT,
    action: filters.action || undefined,
    resource_type: filters.resource_type || undefined,
    from: dateRangeToISO(filters.dateRange),
    actor_id: filters.actorSearch || undefined,
  }), [filters])

  const { data, isLoading } = useAuditLog(queryParams)

  const updateFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: key === 'page' ? (value as number) : 1 }))
  }, [])

  const toggleRow = useCallback((id: string) => {
    setExpandedRow((prev) => (prev === id ? null : id))
  }, [])

  const totalPages = data?.totalPages ?? 0

  return (
    <div className="flex flex-col min-h-screen">
      <PageHeader
        title="Audit Log"
        subtitle="Track all analyst and system actions across the platform"
        stats={data ? (
          <div className="rounded border border-gray-800 bg-gray-900/60 px-2 py-0.5 text-center">
            <span className="font-mono text-xs font-bold text-white">{data.total}</span>
            <span className="ml-1 text-[9px] uppercase tracking-wider text-gray-500">
              {data.total === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        ) : undefined}
      />

      <div className="flex flex-col gap-6 p-6">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Action filter */}
        <select
          value={filters.action}
          onChange={(e) => updateFilter('action', e.target.value)}
          className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs text-gray-300 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
        >
          {ACTION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        {/* Resource type filter */}
        <select
          value={filters.resource_type}
          onChange={(e) => updateFilter('resource_type', e.target.value)}
          className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs text-gray-300 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
        >
          {RESOURCE_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        {/* Date range filter */}
        <select
          value={filters.dateRange}
          onChange={(e) => updateFilter('dateRange', e.target.value)}
          className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs text-gray-300 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
        >
          {DATE_RANGE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        {/* Actor search */}
        <input
          type="text"
          placeholder="Filter by actor ID..."
          value={filters.actorSearch}
          onChange={(e) => updateFilter('actorSearch', e.target.value)}
          className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30 w-56"
        />

      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-800/60">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-gray-800/60 bg-gray-900/50">
              <th className="px-4 py-3 font-medium text-gray-400 uppercase tracking-wider text-[10px]">Timestamp</th>
              <th className="px-4 py-3 font-medium text-gray-400 uppercase tracking-wider text-[10px]">Actor</th>
              <th className="px-4 py-3 font-medium text-gray-400 uppercase tracking-wider text-[10px]">Action</th>
              <th className="px-4 py-3 font-medium text-gray-400 uppercase tracking-wider text-[10px]">Resource</th>
              <th className="px-4 py-3 font-medium text-gray-400 uppercase tracking-wider text-[10px]">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/40">
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                  <div className="flex items-center justify-center gap-2">
                    <svg className="h-4 w-4 animate-spin text-cyan-400" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Loading audit log...
                  </div>
                </td>
              </tr>
            )}

            {!isLoading && (!data || data.items.length === 0) && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                  No audit log entries found for the selected filters.
                </td>
              </tr>
            )}

            {data?.items.map((entry) => (
              <AuditRow
                key={entry.id}
                entry={entry}
                isExpanded={expandedRow === entry.id}
                onToggle={() => toggleRow(entry.id)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-500 tabular-nums">
            Page {filters.page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={!data?.hasPreviousPage}
              onClick={() => updateFilter('page', filters.page - 1)}
              className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              disabled={!data?.hasNextPage}
              onClick={() => updateFilter('page', filters.page + 1)}
              className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  )
}

function AuditRow({
  entry,
  isExpanded,
  onToggle,
}: {
  entry: AuditEntry
  isExpanded: boolean
  onToggle: () => void
}) {
  const hasDetails = entry.details && Object.keys(entry.details).length > 0

  return (
    <>
      <tr
        className={`transition-colors cursor-pointer hover:bg-gray-800/30 ${isExpanded ? 'bg-gray-800/20' : ''}`}
        onClick={onToggle}
      >
        <td className="px-4 py-2.5 text-gray-300 font-mono tabular-nums whitespace-nowrap">
          {formatTimestamp(entry.created_at)}
        </td>
        <td className="px-4 py-2.5">
          <div className="flex flex-col">
            <span className="text-gray-300 truncate max-w-[180px]">
              {entry.actor_email ?? entry.actor_id ?? 'System'}
            </span>
            {entry.actor_role && (
              <span className="text-[10px] text-gray-500 uppercase tracking-wider">{entry.actor_role}</span>
            )}
          </div>
        </td>
        <td className="px-4 py-2.5">
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${actionBadgeClasses(entry.action)}`}>
            {formatAction(entry.action)}
          </span>
        </td>
        <td className="px-4 py-2.5">
          <div className="flex flex-col">
            <span className="text-gray-300 capitalize">{entry.resource_type}</span>
            {entry.resource_id && (
              <span className="text-[10px] text-gray-500 font-mono truncate max-w-[200px]">{entry.resource_id}</span>
            )}
          </div>
        </td>
        <td className="px-4 py-2.5 text-gray-500">
          {hasDetails ? (
            <button className="flex items-center gap-1 text-gray-400 hover:text-gray-200 transition-colors">
              <svg
                className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
              <span className="text-[10px]">{Object.keys(entry.details).length} fields</span>
            </button>
          ) : (
            <span className="text-[10px] text-gray-600">--</span>
          )}
        </td>
      </tr>
      {isExpanded && hasDetails && (
        <tr className="bg-gray-900/40">
          <td colSpan={5} className="px-4 py-3">
            <pre className="rounded-lg bg-gray-950 border border-gray-800/60 p-3 text-[11px] text-gray-300 font-mono overflow-x-auto max-h-64">
              {JSON.stringify(entry.details, null, 2)}
            </pre>
          </td>
        </tr>
      )}
    </>
  )
}
