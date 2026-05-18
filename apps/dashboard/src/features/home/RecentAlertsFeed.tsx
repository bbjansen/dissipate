'use client'

import clsx from 'clsx'
import { useRecentAlerts, type AlertItem } from './hooks/useStats'

const SEVERITY_CONFIG: Record<string, { label: string; cls: string }> = {
  critical: { label: 'Critical', cls: 'bg-red-600 text-white' },
  high:     { label: 'High',     cls: 'bg-orange-500 text-white' },
  medium:   { label: 'Medium',   cls: 'bg-amber-500 text-gray-900' },
  low:      { label: 'Low',      cls: 'bg-blue-500 text-white' },
  info:     { label: 'Info',     cls: 'bg-gray-600 text-gray-200' },
}
const DEFAULT_SEVERITY = { label: 'Unknown', cls: 'bg-gray-600 text-gray-200' }

function formatTimeAgo(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000)
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function RecentAlertsFeed() {
  const { data, isLoading, isError } = useRecentAlerts()

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Recent Alerts</h2>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-gray-800" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Recent Alerts</h2>
        <p className="text-sm text-red-400">Failed to load alerts.</p>
      </div>
    )
  }

  const alerts = data ?? []

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-4">Recent Alerts</h2>
      {alerts.length === 0 ? (
        <p className="text-sm text-gray-500">No recent alerts.</p>
      ) : (
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {alerts.map((alert) => {
            const severity = SEVERITY_CONFIG[alert.severity] ?? DEFAULT_SEVERITY
            return (
              <div
                key={alert.alert_id}
                className="flex items-start gap-3 rounded-lg bg-gray-800/50 px-3 py-2.5"
              >
                <span
                  className={clsx(
                    'mt-0.5 inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium',
                    severity.cls,
                  )}
                >
                  {severity.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-200 truncate">{alert.title}</p>
                </div>
                <span className="shrink-0 text-xs text-gray-500">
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
