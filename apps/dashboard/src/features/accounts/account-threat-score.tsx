'use client';

import clsx from 'clsx';
import { useAccountThreat, type ThreatBand } from './hooks/use-accounts';

const BAND_STYLE: Record<ThreatBand, { bg: string; text: string; bar: string; label: string }> = {
  critical: {
    bg: 'bg-red-900/40 border-red-500/40',
    text: 'text-red-300',
    bar: 'bg-red-500',
    label: 'CRITICAL',
  },
  high: {
    bg: 'bg-orange-900/40 border-orange-500/40',
    text: 'text-orange-300',
    bar: 'bg-orange-500',
    label: 'HIGH',
  },
  moderate: {
    bg: 'bg-amber-900/40 border-amber-500/40',
    text: 'text-amber-300',
    bar: 'bg-amber-500',
    label: 'MODERATE',
  },
  low: {
    bg: 'bg-emerald-900/40 border-emerald-500/40',
    text: 'text-emerald-300',
    bar: 'bg-emerald-500',
    label: 'LOW',
  },
};

/**
 * The unified, backend-derived threat score for an account (GET
 * /accounts/:id/threat) — one auditable band + 0-100 score + explainable
 * reasons, replacing the client-side max(automation,coordination) heuristic.
 * Renders nothing until the account has a server-side score; the parent panel
 * keeps its local classification as the fallback.
 */
export function UnifiedThreatScore({ platformAuthorId }: { platformAuthorId: string }) {
  const { data: threat } = useAccountThreat(platformAuthorId);
  if (!threat?.scored) return null;
  const style = BAND_STYLE[threat.band];
  const pct = Math.round(threat.threat_score * 100);

  return (
    <div className={clsx('rounded-lg border px-3 py-2.5', style.bg)}>
      <div className="flex items-center justify-between">
        <span className={clsx('text-xs font-bold tracking-wider', style.text)}>
          {style.label} THREAT
        </span>
        <span className={clsx('font-mono text-sm font-bold tabular-nums', style.text)}>{pct}</span>
      </div>
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/30">
        <div className={clsx('h-full rounded-full', style.bar)} style={{ width: `${pct}%` }} />
      </div>
      {threat.reasons.length > 0 && (
        <ul className="mt-2 space-y-1">
          {threat.reasons.slice(0, 4).map((r) => (
            <li key={r.code} className="text-[11px] text-content-secondary">
              &bull; {r.label}
            </li>
          ))}
        </ul>
      )}
      {threat.freshness < 0.5 && (
        <p className="mt-1.5 text-[10px] text-content-muted">
          Decayed for inactivity (freshness {Math.round(threat.freshness * 100)}%)
        </p>
      )}
    </div>
  );
}
