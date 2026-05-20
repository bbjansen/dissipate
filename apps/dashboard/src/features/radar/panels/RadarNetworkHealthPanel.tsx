'use client';

import { useRadarNetwork } from '../hooks/useRadarRpc';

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
  if (score >= 80) return { stroke: '#22c55e', text: 'text-emerald-400', label: 'Healthy' };
  if (score >= 50) return { stroke: '#f59e0b', text: 'text-amber-400', label: 'Elevated' };
  return { stroke: '#ef4444', text: 'text-red-400', label: 'Critical' };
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
        <circle
          cx="60" cy="60" r={radius}
          stroke="var(--bg-subtle)"
          strokeWidth="8"
          fill="none"
        />
        {/* Score arc */}
        <circle
          cx="60" cy="60" r={radius}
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
        <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">{color.label}</span>
      </div>
    </div>
  );
}

export function RadarNetworkHealthPanel() {
  const { data: network, isLoading, error } = useRadarNetwork();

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
        <svg className="h-8 w-8 text-[var(--accent-danger)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load network data</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const followers = network?.followers_count ?? 0;
  const following = network?.following_count ?? 0;
  const flagged = network?.flagged_count ?? 0;
  const total = followers + following;
  const score = healthScore(flagged, total);

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      <HealthGauge score={score} />

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-center">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Followers</span>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatCompact(followers)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-center">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Following</span>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatCompact(following)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-center">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Flagged</span>
          <p className={`text-sm font-mono font-bold mt-1 ${flagged > 0 ? 'text-[var(--accent-danger)]' : 'text-[var(--text-muted)]'}`}>
            {formatCompact(flagged)}
          </p>
        </div>
      </div>
    </div>
  );
}
