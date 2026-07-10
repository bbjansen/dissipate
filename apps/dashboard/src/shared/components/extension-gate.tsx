'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useExtensionDetection } from '@/shared/hooks/use-extension-detection.hook';
import { LandingPage, ShieldIcon, WelcomeAffirmation } from './landing-page';
import { CollectorConnectionBadge } from './collector-connection-badge';

/**
 * Routes that must render regardless of extension state — the OAuth callback
 * has to complete its redirect handshake, and the account connect flow needs
 * to be reachable without the extension so it can be added mid-onboarding.
 */
const ALLOWLIST = ['/auth/x/callback'];

/** How long the "extension detected — welcome" affirmation lingers. */
const WELCOME_DURATION_MS = 1600;

/**
 * The single top-level gate for the extension-first product: the dashboard is
 * a view onto the user's *own* extension data, so there is nothing to show
 * without it. While detecting we splash; with no extension we show the unified
 * landing/onboarding; once the extension answers the ping the whole app
 * unlocks live (the detection hook keeps re-pinging).
 *
 * When the flip happens *live* (a visitor installs while sitting on the
 * landing page, i.e. not-installed → installed) we linger on a brief welcome
 * affirmation so the unlock feels intentional rather than an abrupt swap. A
 * returning user whose extension is already on (detecting → installed) drops
 * straight into the app with no interstitial.
 */
export function ExtensionGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { state } = useExtensionDetection();

  // Track a live install: only true if we ever rendered the landing page first.
  const sawLanding = useRef(false);
  const [welcoming, setWelcoming] = useState(false);

  useEffect(() => {
    if (state === 'not-installed') sawLanding.current = true;
    if (state !== 'installed' || !sawLanding.current) return;
    setWelcoming(true);
    const t = setTimeout(() => setWelcoming(false), WELCOME_DURATION_MS);
    return () => clearTimeout(t);
  }, [state]);

  if (pathname && ALLOWLIST.some((p) => pathname.startsWith(p))) {
    return <>{children}</>;
  }

  if (state === 'installed') {
    if (welcoming) return <WelcomeAffirmation />;
    // Mounting the badge drives the extension-as-login handshake (push the API
    // base the dashboard uses → read the collector identity) and surfaces it.
    return (
      <>
        {children}
        <CollectorConnectionBadge />
      </>
    );
  }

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
