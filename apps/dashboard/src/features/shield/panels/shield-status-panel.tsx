'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Stats {
  total: number;
  today: number;
  week: number;
  tier: number;
  version: string;
  alerts: number;
}

interface AuditStats {
  threats_blocked_today: number;
  accounts_flagged_today: number;
  top_rule: { rule_type: string; count: number } | null;
  total_24h: number;
  breakdown_by_type: Array<{ rule_type: string; action: string; count: number }>;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const TIER_STYLES: Record<number, { bg: string; text: string; label: string }> = {
  1: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', label: 'Basic' },
  2: { bg: 'bg-blue-500/20', text: 'text-blue-400', label: 'Pro' },
  3: { bg: 'bg-purple-500/20', text: 'text-purple-400', label: 'Enterprise' },
};

export function ShieldStatusPanel() {
  const { data: stats, isLoading, error, dataUpdatedAt } = useShieldRpc<Stats>('getStats');
  const { data: auditStats } = useShieldRpc<AuditStats>('getAuditStats');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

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
        <p className="text-xs text-[var(--accent-danger)] text-center">Extension unavailable</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          {error.message || 'Could not connect to the Dissipate extension'}
        </p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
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
        <p className="text-xs text-[var(--text-muted)] text-center">No data yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start collecting data
        </p>
      </div>
    );
  }

  const isActive = stats.total > 0;
  const tier = TIER_STYLES[stats.tier] ?? TIER_STYLES[1];

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Status indicator */}
      <div className="flex items-center gap-3">
        <div className="relative">
          <svg className="h-10 w-10" viewBox="0 0 64 64" fill="none">
            <path
              d="M32 4L8 16v16c0 14.4 10.24 27.84 24 32 13.76-4.16 24-17.6 24-32V16L32 4z"
              stroke={isActive ? 'var(--accent-success)' : 'var(--text-muted)'}
              strokeWidth="2"
              fill="none"
            />
            <path
              d="M24 32l5.5 5.5L40 26"
              stroke={isActive ? 'var(--accent-success)' : 'var(--text-muted)'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {isActive && (
            <div className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p
              className={`text-sm font-bold ${isActive ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`}
            >
              {isActive ? 'ACTIVE' : 'IDLE'}
            </p>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${tier.bg} ${tier.text}`}
            >
              Tier {stats.tier} {tier.label}
            </span>
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">v{stats.version}</p>
        </div>
        {/* Live auto-refresh dot */}
        <div className="flex items-center gap-1 shrink-0" title="Auto-refreshing every 10s">
          <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[9px] text-[var(--text-muted)] uppercase">live</span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Total
          </span>
          <p className="text-lg font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatCompact(stats.total)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Today
          </span>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)] mt-1">
            {formatCompact(stats.today)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Threats
          </span>
          <p
            className={`text-lg font-mono font-bold mt-1 ${(auditStats?.threats_blocked_today ?? 0) > 0 ? 'text-[var(--accent-danger)]' : 'text-[var(--text-muted)]'}`}
          >
            {formatCompact(auditStats?.threats_blocked_today ?? 0)}
          </p>
        </div>
      </div>

      {/* Last updated */}
      {dataUpdatedAt > 0 && (
        <p className="text-[9px] text-[var(--text-muted)] text-right">
          Updated {new Date(dataUpdatedAt).toLocaleTimeString()}
        </p>
      )}
    </div>
  );
}
