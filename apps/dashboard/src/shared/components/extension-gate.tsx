'use client';

import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useExtensionDetection } from '@/shared/hooks/use-extension-detection.hook';
import { LandingPage, ShieldIcon } from './landing-page';

/**
 * Routes that must render regardless of extension state — the OAuth callback
 * has to complete its redirect handshake, and the account connect flow needs
 * to be reachable without the extension so it can be added mid-onboarding.
 */
const ALLOWLIST = ['/auth/x/callback'];

/**
 * The single top-level gate for the extension-first product: the dashboard is
 * a view onto the user's *own* extension data, so there is nothing to show
 * without it. While detecting we splash; with no extension we show the unified
 * landing/onboarding; once the extension answers the ping the whole app
 * unlocks live (the detection hook keeps re-pinging).
 */
export function ExtensionGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { state } = useExtensionDetection();

  if (pathname && ALLOWLIST.some((p) => pathname.startsWith(p))) {
    return <>{children}</>;
  }

  if (state === 'installed') return <>{children}</>;

  if (state === 'detecting') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-primary)]">
        <div className="flex flex-col items-center gap-4">
          <ShieldIcon className="h-12 w-12 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          <p className="text-sm text-[var(--text-secondary)]">Detecting your extension…</p>
        </div>
      </div>
    );
  }

  // not-installed
  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-primary)]">
      <LandingPage />
    </div>
  );
}
