/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import type { Route } from 'next';
import type { Alert } from './hooks/use-alerts';
import { relativeTime, absoluteTime } from '@/shared/utils/time';
import { useAuthStore } from '@/shared/stores/auth.store';

interface AlertFeedProps {
  alerts: Alert[];
  isLoading: boolean;
  onAcknowledge?: (id: string) => void;
  onDismiss?: (id: string) => void;
  onClearFilters?: () => void;
}

/* ---------- Color language ---------- */

const SEVERITY_BORDER: Record<string, string> = {
  critical: 'border-l-[#ef4444]',
  high: 'border-l-[#f97316]',
  medium: 'border-l-[#eab308]',
  low: 'border-l-[#3b82f6]',
  info: 'border-l-[#6b7280]',
};

const SEVERITY_BADGE: Record<string, string> = {
  critical: 'bg-[#ef4444]/15 text-[#ef4444] ring-1 ring-[#ef4444]/30',
  high: 'bg-[#f97316]/15 text-[#f97316] ring-1 ring-[#f97316]/30',
  medium: 'bg-[#eab308]/15 text-[#eab308] ring-1 ring-[#eab308]/30',
  low: 'bg-[#3b82f6]/15 text-[#3b82f6] ring-1 ring-[#3b82f6]/30',
  info: 'bg-[#6b7280]/15 text-[#6b7280] ring-1 ring-[#6b7280]/30',
};

const SEVERITY_DOT: Record<string, string> = {
  critical: 'bg-[#ef4444]',
  high: 'bg-[#f97316]',
  medium: 'bg-[#eab308]',
  low: 'bg-[#3b82f6]',
  info: 'bg-[#6b7280]',
};

const TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  score_threshold: {
    label: 'Score threshold',
    cls: 'bg-purple-600/15 text-purple-400 ring-1 ring-purple-500/20',
  },
  new_coordination: {
    label: 'New coordination',
    cls: 'bg-cyan-600/15 text-accent ring-1 ring-cyan-500/20',
  },
  campaign_detected: {
    label: 'Campaign detected',
    cls: 'bg-emerald-600/15 text-emerald-400 ring-1 ring-emerald-500/20',
  },
};

/* ---------- Helpers ---------- */

function isRecentAlert(isoDate: string): boolean {
  return Date.now() - new Date(isoDate).getTime() < 120_000;
}

/* ---------- Skeleton ---------- */

function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="rounded-xl border-l-4 border-l-gray-700 bg-white/[0.02] p-4">
          <div className="flex items-start gap-3">
            <div className="space-y-2 flex-1">
              <div className="flex gap-2">
                <div className="h-5 w-16 animate-pulse rounded-full bg-gray-800" />
                <div className="h-5 w-24 animate-pulse rounded-full bg-gray-800" />
              </div>
              <div className="h-4 w-3/4 animate-pulse rounded bg-gray-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-gray-800" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Empty State ---------- */

function EmptyState({ onClearFilters }: { onClearFilters?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-4">
      {/* Shield with checkmark */}
      <div className="relative mb-6">
        <div className="h-20 w-20 rounded-2xl bg-emerald-500/10 flex items-center justify-center ring-1 ring-emerald-500/20">
          <svg
            className="h-10 w-10 text-emerald-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
            />
          </svg>
        </div>
        <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-emerald-500/20 flex items-center justify-center ring-1 ring-emerald-500/30">
          <svg
            className="h-4 w-4 text-emerald-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
      </div>
      <p className="text-xs font-semibold text-content">All clear</p>
      <p className="text-xs text-content-muted mt-1.5 text-center max-w-xs">
        No alerts match the current filters. The monitored environment is operating within expected
        parameters.
      </p>
      {onClearFilters && (
        <button
          onClick={onClearFilters}
          className="mt-4 rounded-lg border border-border bg-gray-800 px-4 py-1.5 text-xs font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
        >
          Clear filters
        </button>
      )}
    </div>
  );
}

/* ---------- Confirmation Dialog ---------- */

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  confirmClass: string;
  onConfirm: () => void;
  onCancel: () => void;
}

function ConfirmDialog({
  title,
  description,
  confirmLabel,
  confirmClass,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="rounded-xl border border-border bg-surface-secondary p-5 shadow-2xl max-w-sm w-full mx-4">
        <p className="text-xs font-semibold text-content">{title}</p>
        <p className="text-xs text-content-secondary mt-2">{description}</p>
        <div className="flex items-center justify-end gap-2 mt-5">
          <button
            onClick={onCancel}
            className="rounded-lg border border-border bg-gray-800 px-4 py-1.5 text-xs font-medium text-content hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={clsx(
              'rounded-lg px-4 py-1.5 text-xs font-medium transition-colors',
              confirmClass
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Alert Card ---------- */

interface AlertCardProps {
  alert: Alert;
  onAcknowledge?: (id: string) => void;
  onDismiss?: (id: string) => void;
}

function AlertCard({ alert, onAcknowledge, onDismiss }: AlertCardProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [expanded, setExpanded] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'acknowledge' | 'dismiss' | null>(null);
  const isAcknowledged = !!alert.acknowledged_at;
  const isNew = isRecentAlert(alert.created_at);

  const handleConfirm = useCallback(() => {
    if (confirmAction === 'acknowledge' && onAcknowledge) {
      onAcknowledge(alert.alert_id);
    } else if (confirmAction === 'dismiss' && onDismiss) {
      onDismiss(alert.alert_id);
    }
    setConfirmAction(null);
  }, [confirmAction, alert.alert_id, onAcknowledge, onDismiss]);

  const typeBadge = TYPE_BADGE[alert.type] ?? {
    label: alert.type,
    cls: 'bg-gray-600/15 text-content-secondary ring-1 ring-gray-500/20',
  };

  return (
    <>
      <div
        className={clsx(
          'group rounded-xl border-l-4 bg-white/[0.02] transition-all hover:bg-white/[0.04]',
          SEVERITY_BORDER[alert.severity] ?? 'border-l-gray-600',
          isAcknowledged && 'opacity-50',
          isNew && !isAcknowledged && 'animate-pulse-subtle'
        )}
      >
        <div className="px-4 py-3">
          {/* Top row: badges + actions */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {/* Severity badge */}
              <span
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                  SEVERITY_BADGE[alert.severity] ?? 'bg-gray-600/15 text-content-secondary'
                )}
              >
                <span
                  className={clsx(
                    'h-1.5 w-1.5 rounded-full',
                    SEVERITY_DOT[alert.severity] ?? 'bg-gray-500'
                  )}
                />
                {alert.severity}
              </span>

              {/* Type badge */}
              <span
                className={clsx(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-medium',
                  typeBadge.cls
                )}
              >
                {typeBadge.label}
              </span>

              {/* Acknowledged badge */}
              {isAcknowledged && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-400 ring-1 ring-blue-500/20">
                  <svg
                    className="h-3 w-3"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  Acknowledged
                </span>
              )}

              {/* New indicator */}
              {isNew && !isAcknowledged && (
                <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
                  New
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1 shrink-0 opacity-40 hover:opacity-100 transition-opacity">
              {onAcknowledge && !isAcknowledged && (
                <button
                  onClick={() => {
                    if (isAuthenticated) setConfirmAction('acknowledge');
                  }}
                  disabled={!isAuthenticated}
                  title={
                    !isAuthenticated ? 'Connect with X to use this feature' : 'Acknowledge alert'
                  }
                  className={`rounded-lg p-1.5 text-content-muted transition-colors ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'hover:bg-blue-500/10 hover:text-blue-400'}`}
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                </button>
              )}
              {onDismiss && (
                <button
                  onClick={() => {
                    if (isAuthenticated) setConfirmAction('dismiss');
                  }}
                  disabled={!isAuthenticated}
                  title={!isAuthenticated ? 'Connect with X to use this feature' : 'Dismiss alert'}
                  className={`rounded-lg p-1.5 text-content-muted transition-colors ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#ef4444]/10 hover:text-[#ef4444]'}`}
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Title */}
          <p className="mt-2 text-xs font-semibold text-content leading-snug">{alert.title}</p>

          {/* Body preview / expandable */}
          {alert.body && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="mt-1.5 text-left w-full group/body"
            >
              <p
                className={clsx(
                  'text-xs text-content-secondary leading-relaxed',
                  !expanded && 'line-clamp-2'
                )}
              >
                {alert.body}
              </p>
              {alert.body.length > 120 && (
                <span className="text-[10px] text-content-muted group-hover/body:text-content-secondary transition-colors mt-0.5 inline-block">
                  {expanded ? 'Show less' : 'Show more'}
                </span>
              )}
            </button>
          )}

          {/* Footer: timestamp + links */}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs border-t border-border/50 pt-2.5">
            <span
              className="font-mono text-[11px] text-content-muted tabular-nums"
              title={absoluteTime(alert.created_at)}
            >
              {relativeTime(alert.created_at)}
            </span>
            <span className="font-mono text-[10px] text-content-muted tabular-nums hidden sm:inline">
              {absoluteTime(alert.created_at)}
            </span>
            {alert.account_id && (
              <Link
                href={`/accounts/${alert.account_id}` as Route}
                className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors"
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                  />
                </svg>
                <span className="font-mono text-[11px]">{alert.account_id.slice(0, 8)}</span>
              </Link>
            )}
            {alert.campaign_id && (
              <Link
                href={`/campaigns/${alert.campaign_id}` as Route}
                className="inline-flex items-center gap-1 text-purple-400 hover:text-purple-300 transition-colors"
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"
                  />
                </svg>
                <span className="font-mono text-[11px]">{alert.campaign_id.slice(0, 8)}</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation dialog */}
      {confirmAction === 'acknowledge' && (
        <ConfirmDialog
          title="Acknowledge alert"
          description={`Mark "${alert.title}" as acknowledged? This indicates the alert has been reviewed by an analyst.`}
          confirmLabel="Acknowledge"
          confirmClass="bg-blue-600 text-content hover:bg-blue-500"
          onConfirm={handleConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {confirmAction === 'dismiss' && (
        <ConfirmDialog
          title="Dismiss alert"
          description={`Dismiss "${alert.title}"? This will remove the alert from the active feed. This action cannot be undone.`}
          confirmLabel="Dismiss"
          confirmClass="bg-[#ef4444] text-content hover:bg-[#ef4444]/80"
          onConfirm={handleConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </>
  );
}

/* ---------- Feed ---------- */

export function AlertFeed({
  alerts,
  isLoading,
  onAcknowledge,
  onDismiss,
  onClearFilters,
}: AlertFeedProps) {
  if (isLoading) return <LoadingSkeleton />;
  if (alerts.length === 0) return <EmptyState onClearFilters={onClearFilters} />;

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
  );
}
