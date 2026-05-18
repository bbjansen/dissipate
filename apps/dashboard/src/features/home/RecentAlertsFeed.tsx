'use client'

import clsx from 'clsx'
import { useRecentAlerts, type AlertItem } from './hooks/useStats'

const SEVERITY_CONFIG: Record<
  string,
  { label: string; borderColor: string; badgeCls: string; iconColor: string }
> = {
  critical: {
    label: 'CRIT',
    borderColor: 'border-l-red-500',
    badgeCls: 'bg-red-500/15 text-red-400 ring-red-500/20',
    iconColor: 'text-red-400',
  },
  high: {
    label: 'HIGH',
    borderColor: 'border-l-orange-500',
    badgeCls: 'bg-orange-500/15 text-orange-400 ring-orange-500/20',
    iconColor: 'text-orange-400',
  },
  medium: {
    label: 'MED',
    borderColor: 'border-l-amber-500',
    badgeCls: 'bg-amber-500/15 text-amber-400 ring-amber-500/20',
    iconColor: 'text-amber-400',
  },
  low: {
    label: 'LOW',
    borderColor: 'border-l-blue-500',
    badgeCls: 'bg-blue-500/15 text-blue-400 ring-blue-500/20',
    iconColor: 'text-blue-400',
  },
  info: {
    label: 'INFO',
    borderColor: 'border-l-gray-600',
    badgeCls: 'bg-gray-700/40 text-gray-400 ring-gray-600/20',
    iconColor: 'text-gray-500',
  },
}
const DEFAULT_SEVERITY = {
  label: 'UNK',
  borderColor: 'border-l-gray-600',
  badgeCls: 'bg-gray-700/40 text-gray-400 ring-gray-600/20',
  iconColor: 'text-gray-500',
}

function formatTimeAgo(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

function formatTimestamp(isoDate: string): string {
  const date = new Date(isoDate)
  if (isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export function RecentAlertsFeed() {
  const { data, isLoading, isError } = useRecentAlerts()

  const panelHeader = (
    <div className="mb-3 flex items-center justify-between">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Recent Alerts
        </h2>
        <p className="mt-0.5 text-[10px] text-gray-600 font-mono">
          Latest threat notifications
        </p>
      </div>
      {data && data.length > 0 && (
        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-red-400 ring-1 ring-red-500/20">
          {data.length} recent
        </span>
      )}
    </div>
  )

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <div className="space-y-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-gray-800/50" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <p className="text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load alerts
        </p>
      </div>
    )
  }

  const alerts = data ?? []

  return (
    <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      {panelHeader}
      {alerts.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-gray-600 font-mono">
            No active alerts &mdash; all clear
          </p>
        </div>
      ) : (
        <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1 scrollbar-thin">
          {alerts.map((alert) => {
            const severity =
              SEVERITY_CONFIG[alert.severity] ?? DEFAULT_SEVERITY
            return (
              <div
                key={alert.alert_id}
                className={clsx(
                  'flex items-start gap-2.5 rounded border-l-2 bg-gray-800/30 px-3 py-2 transition-colors hover:bg-gray-800/50',
                  severity.borderColor,
                )}
              >
                <span
                  className={clsx(
                    'mt-0.5 inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-mono font-bold ring-1',
                    severity.badgeCls,
                  )}
                >
                  {severity.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-gray-300 leading-snug truncate">
                    {alert.title}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="text-[10px] font-mono text-gray-600">
                      {formatTimestamp(alert.created_at)}
                    </span>
                    <span className="text-[10px] font-mono text-gray-700">
                      {alert.type}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 text-[10px] font-mono text-gray-600 tabular-nums mt-0.5">
                  {formatTimeAgo(alert.created_at)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
