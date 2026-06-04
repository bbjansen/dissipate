/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useRadarScanStatus, useRequestRadarScan, useRadarNetwork } from '../hooks/use-radar-rpc';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from '@/shared/components/connect-x-button';
import { ApiError } from '@/shared/api/api.client';

type ScanStatus = 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';

const STATUS_STYLES: Record<ScanStatus, { bg: string; text: string; label: string }> = {
  idle: { bg: 'bg-gray-500/20', text: 'text-[var(--text-muted)]', label: 'IDLE' },
  pending: { bg: 'bg-amber-500/20', text: 'text-amber-400', label: 'PENDING' },
  in_progress: { bg: 'bg-blue-500/20', text: 'text-blue-400', label: 'SCANNING' },
  complete: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', label: 'COMPLETE' },
  failed: { bg: 'bg-red-500/20', text: 'text-red-400', label: 'FAILED' },
};

function formatTimeAgo(dateStr: string | null): string {
  if (!dateStr) return 'Never';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function isAuthError(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 401;
}

function UnauthenticatedState() {
  return (
    <div className="h-full flex flex-col items-center justify-center p-6 gap-4">
      <svg
        className="h-12 w-12 text-[var(--text-muted)]"
        fill="none"
        viewBox="0 0 64 64"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <circle cx="32" cy="32" r="28" />
        <circle cx="32" cy="32" r="18" strokeOpacity="0.4" />
        <circle cx="32" cy="32" r="8" strokeOpacity="0.3" />
      </svg>
      <p className="text-sm text-[var(--text-secondary)] text-center font-medium">
        Connect with X to enable network scanning
      </p>
      <p className="text-xs text-[var(--text-muted)] text-center max-w-[220px]">
        Link your X account to scan your followers and following for threats
      </p>
      <ConnectXButton size="sm" />
    </div>
  );
}

function ReadyToScanState({ onScan, isPending }: { onScan: () => void; isPending: boolean }) {
  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Status indicator */}
      <div className="flex items-center gap-3">
        <svg className="h-10 w-10" viewBox="0 0 64 64" fill="none">
          <circle
            cx="32"
            cy="32"
            r="28"
            stroke="var(--accent-success)"
            strokeWidth="1.5"
            fill="none"
          />
          <circle
            cx="32"
            cy="32"
            r="18"
            stroke="var(--accent-success)"
            strokeWidth="1"
            strokeOpacity="0.4"
            fill="none"
          />
          <circle
            cx="32"
            cy="32"
            r="8"
            stroke="var(--accent-success)"
            strokeWidth="1"
            strokeOpacity="0.3"
            fill="none"
          />
        </svg>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase bg-emerald-500/20 text-emerald-400">
              READY
            </span>
          </div>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5">No previous scans</p>
        </div>
      </div>

      {/* Explanation */}
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-2">
        <p className="text-xs text-[var(--text-secondary)] text-center">
          Your account is connected and ready to scan
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[220px]">
          Start your first scan to analyze your network for suspicious accounts, bots, and
          coordinated campaigns
        </p>
      </div>

      {/* Scan Now button */}
      <button
        onClick={onScan}
        disabled={isPending}
        className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all ${
          isPending
            ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)] cursor-not-allowed'
            : 'bg-blue-500/20 text-blue-400 border border-blue-500/30 hover:bg-blue-500/30'
        }`}
      >
        {isPending ? 'Requesting...' : 'Scan Now'}
      </button>
    </div>
  );
}

function CoverageBar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
      <div
        className="h-full rounded-full bg-blue-400 transition-all duration-500"
        style={{ width: `${Math.min(100, pct)}%` }}
      />
    </div>
  );
}

export function RadarScanStatusPanel() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: status, isLoading, error } = useRadarScanStatus();
  const { data: network } = useRadarNetwork();
  const scanMutation = useRequestRadarScan();

  // Not authenticated: show connect prompt
  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  // Handle 401 specifically (token expired mid-session)
  if (error && isAuthError(error)) {
    return <UnauthenticatedState />;
  }

  // Non-auth error
  if (error) {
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
          Failed to load scan status
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  // Authenticated but no scan has ever run
  const scanStatus = status?.status ?? 'idle';
  const neverScanned = scanStatus === 'idle' && !status?.requested_at && !status?.completed_at;

  if (neverScanned) {
    return (
      <ReadyToScanState
        onScan={() => scanMutation.mutate(undefined)}
        isPending={scanMutation.isPending}
      />
    );
  }

  const style = STATUS_STYLES[scanStatus];
  const isScanning = scanStatus === 'in_progress' || scanStatus === 'pending';

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Status indicator */}
      <div className="flex items-center gap-3">
        <div className="relative">
          <svg className="h-10 w-10" viewBox="0 0 64 64" fill="none">
            <circle
              cx="32"
              cy="32"
              r="28"
              stroke={
                isScanning
                  ? 'var(--accent-primary)'
                  : scanStatus === 'complete'
                    ? 'var(--accent-success)'
                    : 'var(--text-muted)'
              }
              strokeWidth="1.5"
              fill="none"
            />
            <circle
              cx="32"
              cy="32"
              r="18"
              stroke="var(--accent-primary)"
              strokeWidth="1"
              strokeOpacity="0.4"
              fill="none"
            />
            <circle
              cx="32"
              cy="32"
              r="8"
              stroke="var(--accent-primary)"
              strokeWidth="1"
              strokeOpacity="0.3"
              fill="none"
            />
            {isScanning && (
              <line
                x1="32"
                y1="32"
                x2="32"
                y2="6"
                stroke="var(--accent-primary)"
                strokeWidth="1.5"
                strokeOpacity="0.6"
              >
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0 32 32"
                  to="360 32 32"
                  dur="4s"
                  repeatCount="indefinite"
                />
              </line>
            )}
          </svg>
          {isScanning && (
            <div className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-blue-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${style.bg} ${style.text}`}
            >
              {style.label}
            </span>
          </div>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
            Last scan: {formatTimeAgo(status?.completed_at ?? null)}
          </p>
        </div>
        {isScanning && (
          <div className="flex items-center gap-1 shrink-0">
            <div className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-[9px] text-[var(--text-muted)] uppercase">live</span>
          </div>
        )}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Requested
          </span>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatTimeAgo(status?.requested_at ?? null)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Completed
          </span>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatTimeAgo(status?.completed_at ?? null)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Discovered
          </span>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)] mt-1">
            {status?.accounts_discovered ?? '-'}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Flagged
          </span>
          <p
            className={`text-lg font-mono font-bold mt-1 ${(status?.flagged_accounts ?? 0) > 0 ? 'text-[var(--accent-danger)]' : 'text-[var(--text-muted)]'}`}
          >
            {status?.flagged_accounts ?? '-'}
          </p>
        </div>
      </div>

      {/* Scan coverage */}
      {scanStatus === 'complete' && network && network.scanned_count > 0 && (
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
              Coverage
            </span>
            {network.scan_coverage_pct !== null && (
              <span className="text-[10px] font-mono font-bold text-blue-400">
                {network.scan_coverage_pct}%
              </span>
            )}
          </div>
          <CoverageBar pct={network.scan_coverage_pct ?? 0} />
          <p className="text-[10px] text-[var(--text-secondary)]">
            Scanned {network.scanned_count.toLocaleString()}
            {network.total_network_size !== null
              ? ` of ${network.total_network_size.toLocaleString()} accounts`
              : ' accounts'}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">
            {network.scanned_followers.toLocaleString()} followers,{' '}
            {network.scanned_following.toLocaleString()} following scanned
          </p>
          <p className="text-[10px] text-[var(--text-muted)] italic">
            Next scan will continue from where it left off
          </p>
        </div>
      )}

      {/* Scan Now button */}
      <button
        onClick={() => scanMutation.mutate(undefined)}
        disabled={isScanning || scanMutation.isPending}
        className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all ${
          isScanning || scanMutation.isPending
            ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)] cursor-not-allowed'
            : 'bg-blue-500/20 text-blue-400 border border-blue-500/30 hover:bg-blue-500/30'
        }`}
      >
        {scanMutation.isPending ? 'Requesting...' : isScanning ? 'Scan in Progress...' : 'Scan Now'}
      </button>
      {scanMutation.isError && (
        <p className="text-[10px] text-[var(--accent-danger)] text-center">
          {scanMutation.error.message}
        </p>
      )}
    </div>
  );
}
