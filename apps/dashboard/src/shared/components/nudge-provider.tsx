'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
  useCallback,
} from 'react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from './connect-x-button';

interface NudgeContextValue {
  dismissForSession: () => void;
}

const NudgeContext = createContext<NudgeContextValue>({ dismissForSession: () => {} });
export const useNudge = () => useContext(NudgeContext);

// Show the connect nudge only after real engagement (not on the 3rd click).
const PAGE_VISIT_THRESHOLD = 8;
// Once dismissed, respect that intent for a week rather than re-prompting every
// new browser session.
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const DISMISS_UNTIL_KEY = 'dissipate_nudge_dismissed_until';

/** True while the user's last dismissal is still inside the cooldown window. */
function inDismissCooldown(): boolean {
  const until = Number(localStorage.getItem(DISMISS_UNTIL_KEY) ?? 0);
  return Number.isFinite(until) && Date.now() < until;
}

export function NudgeProvider({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const pathname = usePathname();
  const [showBanner, setShowBanner] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pageVisits = useRef(0);

  useEffect(() => {
    if (isAuthenticated || dismissed) return;

    pageVisits.current += 1;
    if (pageVisits.current >= PAGE_VISIT_THRESHOLD && !inDismissCooldown()) {
      setShowBanner(true);
    }
  }, [pathname, isAuthenticated, dismissed]);

  const dismissForSession = useCallback(() => {
    setShowBanner(false);
    setDismissed(true);
    localStorage.setItem(DISMISS_UNTIL_KEY, String(Date.now() + DISMISS_COOLDOWN_MS));
  }, []);

  return (
    <NudgeContext.Provider value={{ dismissForSession }}>
      {showBanner && !isAuthenticated && (
        <div className="relative z-40 flex items-center justify-between gap-3 border-b border-[var(--border-primary)] bg-[var(--bg-card)] px-4 py-2">
          <p className="text-xs text-[var(--text-secondary)]">
            Connect with X to sync your data across devices and unlock server-side analysis.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <ConnectXButton size="sm" />
            <button
              type="button"
              onClick={dismissForSession}
              className="rounded p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
              aria-label="Dismiss"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {children}
    </NudgeContext.Provider>
  );
}
