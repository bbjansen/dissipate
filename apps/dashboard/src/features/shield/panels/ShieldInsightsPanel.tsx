'use client';

import { useEffect, useRef, useState } from 'react';
import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  alerts: number;
}

interface CoActionAlert {
  text_hash: string;
  author_count: number;
  latest: string;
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

export function ShieldInsightsPanel() {
  const { data: stats, isLoading: statsLoading, error: statsError } = useShieldRpc<Stats>('getStats');
  const { data: coActions, error: coError } = useShieldRpc<{ items: CoActionAlert[] }>('getCoActionAlerts');

  const threatsToday = stats?.alerts ?? 0;
  const coordinated = coActions?.items?.length ?? 0;
  const animatedThreats = useCountUp(threatsToday);

  const error = statsError || coError;

  if (statsLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg className="h-8 w-8 text-[var(--accent-danger)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load insights</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg className="h-8 w-8 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5" />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No insights available</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start collecting data
        </p>
      </div>
    );
  }

  // Daily streak: if today has observations, count it
  const streak = stats.today > 0 ? 1 : 0;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Hero stat */}
      <div className="rounded-xl bg-emerald-500/[0.05] border border-emerald-500/20 p-4 text-center">
        <p className="text-[10px] text-emerald-400 uppercase tracking-widest font-bold">Shield Protected You From</p>
        <p className="text-4xl font-mono font-bold text-emerald-400 mt-2 tabular-nums">{animatedThreats}</p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">threats today</p>
      </div>

      {/* Daily streak */}
      {streak > 0 && (
        <div className="flex items-center justify-center gap-2 rounded-lg bg-[var(--bg-subtle)] py-2 px-3">
          <svg className="h-4 w-4 text-amber-400" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z" clipRule="evenodd" />
          </svg>
          <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Active today</span>
        </div>
      )}

      {/* Breakdown */}
      <div className="grid grid-cols-2 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-danger)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Flagged</span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-danger)]">{formatCompact(threatsToday)}</p>
          <p className="text-[10px] text-[var(--text-muted)]">suspicious items</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-warning)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Coordinated</span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-warning)]">{formatCompact(coordinated)}</p>
          <p className="text-[10px] text-[var(--text-muted)]">attack patterns</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Scanned</span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)]">{formatCompact(stats.today)}</p>
          <p className="text-[10px] text-[var(--text-muted)]">observations today</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-purple-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Total</span>
          </div>
          <p className="text-lg font-mono font-bold text-purple-400">
            {formatCompact(stats.total)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">all time</p>
        </div>
      </div>
    </div>
  );
}
