/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect, useRef, useState } from 'react';
import { useShieldRpc } from '../hooks/use-shield-rpc';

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

/** Animate a number counting up from 0 to `target` over `duration` ms. */
function useCountUp(target: number, duration = 800): number {
  const [value, setValue] = useState(0);
  const prevTarget = useRef(0);

  useEffect(() => {
    if (target === prevTarget.current) return;
    const start = prevTarget.current;
    prevTarget.current = target;
    const diff = target - start;
    if (diff === 0) return;

    const startTime = performance.now();
    let raf: number;

    function tick(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(start + diff * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

/** Human-readable label for a rule_type key. */
function ruleTypeLabel(ruleType: string): string {
  const labels: Record<string, string> = {
    keyword: 'Keyword',
    account: 'Account',
    regex: 'Regex',
    hashtag: 'Hashtag',
    domain: 'Domain',
    sentiment: 'Sentiment',
  };
  return labels[ruleType] ?? ruleType;
}

export function ShieldInsightsPanel() {
  const { data: auditStats, isLoading, error } = useShieldRpc<AuditStats>('getAuditStats');

  const threatsToday = auditStats?.threats_blocked_today ?? 0;
  const flaggedToday = auditStats?.accounts_flagged_today ?? 0;
  const total24h = auditStats?.total_24h ?? 0;
  const topRule = auditStats?.top_rule;
  const breakdown = auditStats?.breakdown_by_type ?? [];
  const animatedThreats = useCountUp(threatsToday);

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
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load insights</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  if (!auditStats) {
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
            d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No insights available</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start collecting data
        </p>
      </div>
    );
  }

  // Active today if any audit events in last 24h
  const isActiveToday = total24h > 0;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Hero stat */}
      <div className="rounded-xl bg-emerald-500/[0.05] border border-emerald-500/20 p-4 text-center">
        <p className="text-[10px] text-emerald-400 uppercase tracking-widest font-bold">
          Shield Protected You From
        </p>
        <p className="text-4xl font-mono font-bold text-emerald-400 mt-2 tabular-nums">
          {animatedThreats}
        </p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">threats blocked today</p>
      </div>

      {/* Daily streak */}
      {isActiveToday && (
        <div className="flex items-center justify-center gap-2 rounded-lg bg-[var(--bg-subtle)] py-2 px-3">
          <svg className="h-4 w-4 text-amber-400" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z"
              clipRule="evenodd"
            />
          </svg>
          <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
            Active today
          </span>
        </div>
      )}

      {/* Top rule badge */}
      {topRule && (
        <div className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] py-2 px-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Top rule (7d)
          </span>
          <span className="text-[10px] font-bold text-[var(--accent-primary)]">
            {ruleTypeLabel(topRule.rule_type)} ({formatCompact(topRule.count)})
          </span>
        </div>
      )}

      {/* Breakdown */}
      <div className="grid grid-cols-2 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-danger)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
              Blocked
            </span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-danger)]">
            {formatCompact(threatsToday)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">hidden today</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-warning)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
              Flagged
            </span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-warning)]">
            {formatCompact(flaggedToday)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">accounts today</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
              24h Total
            </span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)]">
            {formatCompact(total24h)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">rule firings</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-purple-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
              Rules
            </span>
          </div>
          <p className="text-lg font-mono font-bold text-purple-400">
            {formatCompact(breakdown.length)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">active types</p>
        </div>
      </div>

      {/* Breakdown detail list */}
      {breakdown.length > 0 && (
        <div className="space-y-1">
          <p className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mb-1">
            Breakdown (24h)
          </p>
          {breakdown.slice(0, 5).map((b) => (
            <div
              key={`${b.rule_type}-${b.action}`}
              className="flex items-center justify-between rounded bg-[var(--bg-subtle)] px-2 py-1"
            >
              <span className="text-[10px] text-[var(--text-secondary)]">
                {ruleTypeLabel(b.rule_type)} / {b.action}
              </span>
              <span className="text-[10px] font-mono font-bold text-[var(--text-primary)]">
                {formatCompact(b.count)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
