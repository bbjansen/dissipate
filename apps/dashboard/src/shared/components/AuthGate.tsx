'use client';

import { ReactNode } from 'react';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from './ConnectXButton';

interface AuthGateProps {
  children: ReactNode;
  feature: string;
  preview?: string;
  stat?: string;
}

export function AuthGate({ children, feature, preview, stat }: AuthGateProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (isAuthenticated) return <>{children}</>;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-purple-500/5" />

      <div className="relative z-10 flex flex-col items-center gap-4 px-8 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-card)] border border-[var(--border-primary)]">
          <svg className="h-5 w-5 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>

        <h3 className="text-lg font-semibold text-[var(--text-primary)]">{feature}</h3>

        {preview && (
          <p className="max-w-sm text-sm text-[var(--text-secondary)]">{preview}</p>
        )}

        {stat && (
          <p className="text-xs font-mono text-[var(--accent-primary)]">{stat}</p>
        )}

        <ConnectXButton size="md" className="mt-2" />
      </div>
    </div>
  );
}
