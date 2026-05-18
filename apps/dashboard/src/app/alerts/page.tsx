'use client'

import { useState, useMemo, useCallback, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import { AlertStats } from '@/features/alerts/AlertStats'
import { AlertFilters, type FilterState } from '@/features/alerts/AlertFilters'
import { AlertFeed } from '@/features/alerts/AlertFeed'
import { useAlerts, useAcknowledgeAlert, useDismissAlert } from '@/features/alerts/hooks/useAlerts'
import { useAuth } from '@/shared/hooks/useAuth.hook'

const LIMIT = 20

function dateRangeToSince(range: string): string | undefined {
  const now = Date.now()
  switch (range) {
    case '1h': return new Date(now - 3_600_000).toISOString()
    case '24h': return new Date(now - 86_400_000).toISOString()
    case '7d': return new Date(now - 604_800_000).toISOString()
    default: return undefined
  }
}

function useElapsedSeconds(since: number | undefined): number {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (!since) return
    setElapsed(Math.floor((Date.now() - since) / 1000))
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - since) / 1000))
    }, 1000)
    return () => clearInterval(interval)
  }, [since])

  return elapsed
}

function formatElapsed(seconds: number): string {
  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ago`
}

export default function AlertsPage() {
  const [filters, setFilters] = useState<FilterState>({
    severities: [],
    type: '',
    dateRange: '24h',
    page: 1,
  })

  const queryParams = useMemo(() => ({
    page: filters.page,
    limit: LIMIT,
    severity: filters.severities.length === 1 ? filters.severities[0] : undefined,
    type: filters.type || undefined,
    since: dateRangeToSince(filters.dateRange),
  }), [filters])

  const { data, isLoading, dataUpdatedAt } = useAlerts(queryParams)
  const acknowledge = useAcknowledgeAlert()
  const dismiss = useDismissAlert()

  const queryClient = useQueryClient()
  useSocketRoom('alerts:all')

  const handleNewAlert = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['alerts'] })
  }, [queryClient])

  useSocketEvent('new_alert', handleNewAlert)

  const { data: user } = useAuth()
  const canManageAlerts = user && ['analyst', 'guardian', 'staff'].includes(user.role)

  const displayedAlerts = useMemo(() => {
    if (!data) return []
    if (filters.severities.length <= 1) return data.data
    return data.data.filter((a) => filters.severities.includes(a.severity))
  }, [data, filters.severities])

  const elapsed = useElapsedSeconds(dataUpdatedAt || undefined)

  return (
    <div className="flex flex-col gap-6 p-6 min-h-screen">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Alerts Center</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Monitor and respond to coordinated inauthentic behavior detections
          </p>
        </div>
        {dataUpdatedAt > 0 && (
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="tabular-nums">
              Updated {formatElapsed(elapsed)}
            </span>
          </div>
        )}
      </div>

      <AlertStats />

      <AlertFilters
        filters={filters}
        onChange={setFilters}
        total={data?.meta.total ?? 0}
        limit={LIMIT}
      />

      <div className="flex-1 overflow-y-auto">
        <AlertFeed
          alerts={displayedAlerts}
          isLoading={isLoading}
          onAcknowledge={canManageAlerts ? (id) => acknowledge.mutate(id) : undefined}
          onDismiss={canManageAlerts ? (id) => dismiss.mutate(id) : undefined}
        />
      </div>
    </div>
  )
}
