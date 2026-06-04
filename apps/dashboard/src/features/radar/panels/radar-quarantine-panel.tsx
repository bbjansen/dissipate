/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo, useState } from 'react';
import { useRadarGlobalThreats, useRadarThreats, useRadarNetwork } from '../hooks/use-radar-rpc';
import { useAuthStore } from '@/shared/stores/auth.store';
import type { FlaggedAccount } from '../hooks/use-radar-rpc';

const SEVERITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

const SEVERITY_STYLES: Record<string, { bg: string; text: string }> = {
  critical: { bg: 'bg-red-500/20', text: 'text-red-400' },
  high: { bg: 'bg-red-500/20', text: 'text-red-400' },
  medium: { bg: 'bg-amber-500/20', text: 'text-amber-400' },
  low: { bg: 'bg-gray-500/20', text: 'text-[var(--text-muted)]' },
};

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1 w-12 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
      <div
        className={`h-full rounded-full ${color}`}
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  );
}

function ThreatRow({ account }: { account: FlaggedAccount }) {
  const style = SEVERITY_STYLES[account.severity] ?? SEVERITY_STYLES.low;
  const truncatedHandle =
    account.handle.length > 18 ? `${account.handle.slice(0, 18)}...` : account.handle;

  return (
    <div className="px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors">
      <div className="flex items-center gap-2 mb-1">
        <span
          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${style.bg} ${style.text}`}
        >
          {account.severity}
        </span>
        <span
          className="text-xs font-mono text-[var(--text-secondary)] flex-1 truncate"
          title={account.handle}
        >
          {truncatedHandle}
        </span>
      </div>
      <div className="flex items-center gap-4 ml-0.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-[var(--text-muted)]">Auto</span>
          <ScoreBar value={account.automation_score} color="bg-red-400" />
          <span className="text-[10px] font-mono text-[var(--text-muted)] w-7 text-right">
            {Math.round(account.automation_score * 100)}%
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-[var(--text-muted)]">Coord</span>
          <ScoreBar value={account.coordination_score} color="bg-amber-400" />
          <span className="text-[10px] font-mono text-[var(--text-muted)] w-7 text-right">
            {Math.round(account.coordination_score * 100)}%
          </span>
        </div>
      </div>
      {account.reason_summary && (
        <p className="text-[10px] text-[var(--text-muted)] mt-1 ml-0.5 truncate">
          {account.reason_summary}
        </p>
      )}
    </div>
  );
}

function InfoTooltip({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        className="inline-flex items-center justify-center h-3.5 w-3.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] text-[8px] font-bold hover:text-[var(--text-secondary)] transition-colors"
        aria-label="More info"
      >
        ?
      </button>
      {show && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-primary)] text-[9px] text-[var(--text-secondary)] whitespace-nowrap shadow-lg z-10">
          {text}
        </span>
      )}
    </span>
  );
}

export function RadarQuarantinePanel() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const {
    data: globalThreats,
    isLoading: globalLoading,
    error: globalError,
  } = useRadarGlobalThreats();
  const { data: personalThreats, isLoading: personalLoading } = useRadarThreats();
  const { data: network } = useRadarNetwork();

  const isLoading = globalLoading || (isAuthenticated && personalLoading);

  const sorted = useMemo(() => {
    const globalAccounts = globalThreats?.accounts ?? [];
    const personalAccounts =
      isAuthenticated && personalThreats?.accounts ? personalThreats.accounts : [];

    // Merge: deduplicate by handle, personal entries take precedence
    const byHandle = new Map<string, FlaggedAccount>();
    for (const a of globalAccounts) byHandle.set(a.handle, a);
    for (const a of personalAccounts) byHandle.set(a.handle, a);

    return [...byHandle.values()].sort(
      (a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)
    );
  }, [globalThreats, personalThreats, isAuthenticated]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (globalError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg
          className="h-8 w-8 text-[var(--accent-danger)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
          />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">
          Failed to load threat data
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{globalError.message}</p>
      </div>
    );
  }

  if (sorted.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-3 py-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Quarantine
          </span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4">
          <svg
            className="h-8 w-8 text-[var(--text-muted)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
            />
          </svg>
          <p className="text-xs text-[var(--text-muted)] text-center">
            No threats detected in your network
          </p>
          <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
            Run a scan to check your network for suspicious accounts
          </p>
        </div>
      </div>
    );
  }

  const criticalCount = sorted.filter(
    (a) => a.severity === 'critical' || a.severity === 'high'
  ).length;
  const scannedCount = network?.scanned_count ?? 0;
  const totalNetworkSize = network?.total_network_size ?? null;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b border-[var(--border-primary)] px-3 py-2 shrink-0 space-y-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {criticalCount > 0 && (
              <div className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
            )}
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
              Quarantine
            </span>
          </div>
          <span className="inline-flex items-center rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
            {formatCompact(sorted.length)}
          </span>
        </div>
        {isAuthenticated && scannedCount > 0 && (
          <div className="flex items-center gap-1.5">
            <p className="text-[9px] text-[var(--text-muted)]">
              Threats found in {scannedCount.toLocaleString()} scanned accounts
              {totalNetworkSize !== null && (
                <span> ({totalNetworkSize.toLocaleString()} total in network)</span>
              )}
            </p>
            <InfoTooltip text="Run more scans to increase coverage" />
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-primary)]">
        {sorted.map((account) => (
          <ThreatRow key={`${account.handle}-${account.flagged_at}`} account={account} />
        ))}
      </div>
    </div>
  );
}
