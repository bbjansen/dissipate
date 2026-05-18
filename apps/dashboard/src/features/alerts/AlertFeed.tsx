'use client'

import { useState } from 'react'
import clsx from 'clsx'
import Link from 'next/link'
import type { Route } from 'next'
import type { Alert } from './hooks/useAlerts'

interface AlertFeedProps {
  alerts: Alert[]
  isLoading: boolean
  onAcknowledge?: (id: string) => void
  onDismiss?: (id: string) => void
}

const SEVERITY_BORDER: Record<Alert['severity'], string> = {
  critical: 'border-l-red-500',
  high: 'border-l-orange-500',
  medium: 'border-l-yellow-500',
  low: 'border-l-gray-500',
  info: 'border-l-blue-500',
}

const SEVERITY_BADGE: Record<Alert['severity'], string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-500 text-white',
  medium: 'bg-amber-500 text-gray-900',
  low: 'bg-gray-600 text-gray-200',
  info: 'bg-blue-600 text-white',
}

const TYPE_BADGE: Record<Alert['type'], { label: string; cls: string }> = {
  score_threshold: { label: 'Score threshold', cls: 'bg-purple-600/20 text-purple-300' },
  new_coordination: { label: 'New coordination', cls: 'bg-cyan-600/20 text-cyan-300' },
  campaign_detected: { label: 'Campaign detected', cls: 'bg-emerald-600/20 text-emerald-300' },
}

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

function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-900 border border-gray-800" />
      ))}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-gray-500">
      <svg className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <p className="text-sm font-medium">No alerts</p>
      <p className="text-xs mt-1">No alerts match the current filters.</p>
    </div>
  )
}

export function AlertFeed({ alerts, isLoading, onAcknowledge, onDismiss }: AlertFeedProps) {
  if (isLoading) return <LoadingSkeleton />
  if (alerts.length === 0) return <EmptyState />

  return (
    <div className="space-y-2">
      {alerts.map((alert) => (
        <AlertCard
          key={alert.alert_id}
          alert={alert}
          onAcknowledge={onAcknowledge}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  )
}

interface AlertCardProps {
  alert: Alert
  onAcknowledge?: (id: string) => void
  onDismiss?: (id: string) => void
}

function AlertCard({ alert, onAcknowledge, onDismiss }: AlertCardProps) {
  const [expanded, setExpanded] = useState(false)
  const isAcknowledged = !!alert.acknowledged_at

  return (
    <div
      className={clsx(
        'rounded-xl border-l-4 border border-gray-800 bg-gray-900 px-4 py-3 transition-opacity',
        SEVERITY_BORDER[alert.severity],
        isAcknowledged && 'opacity-50',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className={clsx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', SEVERITY_BADGE[alert.severity])}>
            {alert.severity.charAt(0).toUpperCase() + alert.severity.slice(1)}
          </span>
          <span className={clsx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', TYPE_BADGE[alert.type].cls)}>
            {TYPE_BADGE[alert.type].label}
          </span>
          {isAcknowledged && (
            <span className="inline-flex items-center rounded-full bg-blue-600/20 px-2 py-0.5 text-xs font-medium text-blue-300">
              Acknowledged
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-100">{alert.title}</p>
          <p
            className={clsx('mt-1 text-xs text-gray-400 cursor-pointer', !expanded && 'line-clamp-2')}
            onClick={() => setExpanded(!expanded)}
          >
            {alert.body}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-500">
            <span>{formatTimeAgo(alert.created_at)}</span>
            {alert.account_id && (
              <Link href={`/accounts/${alert.account_id}` as Route} className="text-blue-400 hover:text-blue-300 hover:underline">
                Account {alert.account_id.slice(0, 8)}...
              </Link>
            )}
            {alert.campaign_id && (
              <Link href={`/campaigns/${alert.campaign_id}` as Route} className="text-blue-400 hover:text-blue-300 hover:underline">
                Campaign {alert.campaign_id.slice(0, 8)}...
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onAcknowledge && !isAcknowledged && (
            <button
              onClick={() => onAcknowledge(alert.alert_id)}
              title="Acknowledge"
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-800 hover:text-blue-400 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.64 0 8.577 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.64 0-8.577-3.007-9.963-7.178z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          )}
          {onDismiss && (
            <button
              onClick={() => onDismiss(alert.alert_id)}
              title="Dismiss"
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
