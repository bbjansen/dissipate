/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useRadarNetwork, useRadarGlobalThreats } from '../hooks/use-radar-rpc';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from '@/shared/components/connect-x-button';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function healthScore(flagged: number, total: number): number {
  if (total === 0) return 100;
  return Math.max(0, Math.min(100, Math.round(100 - (flagged / total) * 100)));
}

function scoreColor(score: number): { stroke: string; text: string; label: string } {
  if (score >= 80)
    return { stroke: 'var(--accent-success)', text: 'text-emerald-400', label: 'Healthy' };
  if (score >= 50)
    return { stroke: 'var(--accent-warning)', text: 'text-amber-400', label: 'Elevated' };
  return { stroke: 'var(--accent-danger)', text: 'text-red-400', label: 'Critical' };
}

function HealthGauge({ score }: { score: number }) {
  const color = scoreColor(score);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg className="h-36 w-36 -rotate-90" viewBox="0 0 120 120">
        {/* Background track */}
        <circle cx="60" cy="60" r={radius} stroke="var(--bg-subtle)" strokeWidth="8" fill="none" />
        {/* Score arc */}
        <circle
          cx="60"
          cy="60"
          r={radius}
          stroke={color.stroke}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.8s ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-3xl font-mono font-bold ${color.text}`}>{score}</span>
        <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
          {color.label}
        </span>
      </div>
    </div>
  );
}

function EmptyNetworkState({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <div className="h-full flex flex-col items-center justify-center p-6 gap-4">
      <svg
        className="h-16 w-16 text-[var(--text-muted)]"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
        />
      </svg>
      {isAuthenticated ? (
        <>
          <p className="text-sm text-[var(--text-secondary)] text-center font-medium">
            Run your first scan
          </p>
          <p className="text-xs text-[var(--text-muted)] text-center max-w-[220px]">
            Scan your X network to map followers and following, then detect threats in your graph
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-[var(--text-secondary)] text-center font-medium">
            Connect your X account
          </p>
          <p className="text-xs text-[var(--text-muted)] text-center max-w-[220px]">
            Connect your X account and run a scan to map your network
          </p>
          <ConnectXButton size="sm" />
        </>
      )}
    </div>
  );
}

function GlobalThreatFallback({ globalFlagged }: { globalFlagged: number }) {
  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      <div className="rounded-lg bg-[var(--bg-subtle)] p-4 text-center w-full max-w-xs">
        <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
          Global Threats Detected
        </span>
        <p
          className={`text-2xl font-mono font-bold mt-2 ${globalFlagged > 0 ? 'text-[var(--accent-danger)]' : 'text-emerald-400'}`}
        >
          {formatCompact(globalFlagged)}
        </p>
      </div>
      <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[220px]">
        Connect your X account to see personalized network health
      </p>
      <ConnectXButton size="sm" />
    </div>
  );
}

export function RadarNetworkHealthPanel() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: network, isLoading: networkLoading, error: networkError } = useRadarNetwork();
  const { data: globalThreats, isLoading: globalLoading } = useRadarGlobalThreats();

  const isLoading = isAuthenticated ? networkLoading : globalLoading;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  // Not authenticated: show global threat count as fallback
  if (!isAuthenticated) {
    const globalFlagged = globalThreats?.accounts?.length ?? 0;
    return <GlobalThreatFallback globalFlagged={globalFlagged} />;
  }

  // Authenticated but network fetch failed
  if (networkError) {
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
          Failed to load network data
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{networkError.message}</p>
      </div>
    );
  }

  const followers = network?.followers_count ?? 0;
  const following = network?.following_count ?? 0;
  const flagged = network?.flagged_count ?? 0;
  const total = followers + following;

  // Authenticated but graph is empty (no scan has been run)
  if (total === 0 && flagged === 0) {
    return <EmptyNetworkState isAuthenticated />;
  }

  const score = healthScore(flagged, total);
  const totalNetwork = network?.total_network_size ?? null;
  const totalFollowers = network?.total_followers ?? null;
  const totalFollowing = network?.total_following ?? null;
  const scannedCount = network?.scanned_count ?? 0;
  const coveragePct = network?.scan_coverage_pct ?? null;

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      <HealthGauge score={score} />

      {/* Network size & coverage */}
      {totalNetwork !== null && totalNetwork > 0 && (
        <div className="w-full max-w-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-[var(--text-secondary)]">
              Network: {totalNetwork.toLocaleString()} accounts
              {totalFollowers !== null && totalFollowing !== null && (
                <span className="text-[var(--text-muted)]">
                  {' '}
                  ({totalFollowers.toLocaleString()} followers, {totalFollowing.toLocaleString()}{' '}
                  following)
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-400 transition-all duration-500"
                style={{ width: `${Math.min(100, coveragePct ?? 0)}%` }}
              />
            </div>
            {coveragePct !== null && (
              <span className="text-[10px] font-mono font-bold text-blue-400 shrink-0">
                {coveragePct}%
              </span>
            )}
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            Scanned: {scannedCount.toLocaleString()}
            {coveragePct !== null ? ` (${coveragePct}%)` : ''} &mdash; health score based on scanned
            portion
          </p>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-center">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Followers
          </span>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatCompact(followers)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-center">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Following
          </span>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatCompact(following)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-center">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Flagged
          </span>
          <p
            className={`text-sm font-mono font-bold mt-1 ${flagged > 0 ? 'text-[var(--accent-danger)]' : 'text-[var(--text-muted)]'}`}
          >
            {formatCompact(flagged)}
          </p>
        </div>
      </div>
    </div>
  );
}
