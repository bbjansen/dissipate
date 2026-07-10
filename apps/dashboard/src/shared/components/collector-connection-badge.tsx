'use client';

import { ShieldCheck, ShieldAlert, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { useCollectorConnection } from '@/shared/hooks/use-collector-connection.hook';

const TIER_LABELS: Record<number, string> = { 1: 'Free', 2: 'Pro', 3: 'Analyst' };

/**
 * Fixed corner indicator for the extension-as-login connection. Mounting it
 * drives the handshake (via useCollectorConnection): it pushes the API base to
 * the extension and reads back the pseudonymous collector identity, then shows
 * "connected as <collector>" / a connecting spinner / an error pill.
 *
 * Renders nothing when there is no extension — that case is owned by the gate.
 */
export function CollectorConnectionBadge() {
  const { status, identity, error } = useCollectorConnection();

  if (status === 'no-extension' || status === 'detecting') return null;

  const shortId = identity?.collectorId ? identity.collectorId.slice(0, 8) : null;
  const tierLabel = identity ? (TIER_LABELS[identity.tier] ?? `Tier ${identity.tier}`) : null;

  const base =
    'fixed bottom-3 right-3 z-40 flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium ring-1 ring-inset backdrop-blur';

  if (status === 'connected') {
    return (
      <div
        className={clsx(base, 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30')}
        title={`Connected via extension${identity?.apiBaseUrl ? ` · ${identity.apiBaseUrl}` : ''}`}
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        <span className="font-mono tabular-nums">{shortId}</span>
        {tierLabel && <span className="text-emerald-400/70">· {tierLabel}</span>}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        className={clsx(base, 'bg-red-500/10 text-red-300 ring-red-500/30')}
        title={error ?? 'Extension handshake failed'}
      >
        <ShieldAlert className="h-3.5 w-3.5" />
        <span>Extension not connected</span>
      </div>
    );
  }

  // connecting
  return (
    <div className={clsx(base, 'bg-white/[0.04] text-content-secondary ring-white/10')}>
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      <span>Connecting extension…</span>
    </div>
  );
}
