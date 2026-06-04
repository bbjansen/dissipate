'use client';

import { ReactNode } from 'react';
import { useShieldRpc } from '../hooks/use-shield-rpc';

interface TierGateProps {
  children: ReactNode;
  minTier: number;
  feature: string;
  description?: string;
}

/**
 * Gates Shield panels by extension tier (not X auth).
 * Shows an upgrade prompt when the user's tier is below the required level.
 */
export function TierGate({ children, minTier, feature, description }: TierGateProps) {
  const { data: settings } = useShieldRpc<{ tier: number }>('getSettings');
  const tier = settings?.tier ?? 1;

  if (tier >= minTier) return <>{children}</>;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {/* Blurred content behind */}
      <div
        className="pointer-events-none select-none blur-[6px] saturate-50 opacity-40 h-full w-full absolute inset-0"
        aria-hidden="true"
      >
        {children}
      </div>

      {/* Upgrade prompt */}
      <div className="relative z-10 flex flex-col items-center gap-4 px-6 py-8 text-center rounded-xl bg-[var(--bg-card)]/90 backdrop-blur-md border border-blue-500/20 shadow-2xl max-w-xs">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/10 border border-blue-500/20">
          <svg
            className="h-5 w-5 text-blue-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 8.689c0-.864.933-1.406 1.683-.977l7.108 4.061a1.125 1.125 0 010 1.954l-7.108 4.061A1.125 1.125 0 013 16.811V8.69zM12.75 8.689c0-.864.933-1.406 1.683-.977l7.108 4.061a1.125 1.125 0 010 1.954l-7.108 4.061a1.125 1.125 0 01-1.683-.977V8.69z"
            />
          </svg>
        </div>

        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{feature}</h3>

        {description && (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>
        )}

        <div className="rounded-full bg-blue-500/10 border border-blue-500/20 px-3 py-1.5">
          <span className="text-[10px] font-semibold text-blue-400">
            Requires Tier {minTier} — upgrade in extension settings
          </span>
        </div>
      </div>
    </div>
  );
}
