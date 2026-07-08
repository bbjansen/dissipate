'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { useExtensionDetection } from '@/shared/hooks/use-extension-detection.hook';

interface AuthGateProps {
  children: ReactNode;
  feature: string;
  preview?: string;
  stat?: string;
}

/**
 * Single-model gate: the extension is the identity, so the only thing that
 * unlocks a feature is having the extension enabled. The top-level
 * ExtensionGate already guarantees this across the app, so this is a
 * defensive per-surface guard — anything but a definitive "not installed"
 * renders the feature. Connecting an account is never gated here; it is an
 * optional in-feature upsell that only lights up Radar + personal Shield.
 */
export function AuthGate({ children, feature, preview, stat }: AuthGateProps) {
  const { state: extensionState } = useExtensionDetection();

  if (extensionState !== 'not-installed') return <>{children}</>;

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Render actual content behind the blur */}
      <div
        className="pointer-events-none select-none blur-[6px] saturate-50 opacity-60 h-full w-full"
        aria-hidden="true"
      >
        {children}
      </div>

      {/* Overlay with CTA */}
      <div className="absolute inset-0 z-20 flex items-center justify-center">
        <div className="absolute inset-0 bg-[var(--bg-primary)]/40 backdrop-blur-[2px]" />

        <div className="relative z-10 flex flex-col items-center gap-4 px-8 py-10 text-center rounded-xl bg-[var(--bg-card)]/90 backdrop-blur-md border border-[var(--border-primary)] shadow-2xl max-w-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-secondary)] border border-[var(--border-primary)]">
            <svg
              className="h-5 w-5 text-[var(--text-muted)]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
              />
            </svg>
          </div>

          <h3 className="text-lg font-semibold text-[var(--text-primary)]">{feature}</h3>

          {preview && (
            <p className="max-w-xs text-sm text-[var(--text-secondary)] leading-relaxed">
              {preview}
            </p>
          )}

          {stat && <p className="text-xs font-mono text-[var(--accent-primary)]">{stat}</p>}

          <Link
            href="/shield"
            className="mt-1 inline-flex items-center justify-center rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90"
          >
            Enable the extension — it&apos;s free
          </Link>
        </div>
      </div>
    </div>
  );
}
