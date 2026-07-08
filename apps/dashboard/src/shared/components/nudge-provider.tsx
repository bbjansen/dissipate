/* eslint-disable react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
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
import { DownloadExtensionButton } from './download-extension-button';

interface NudgeContextValue {
  dismissForSession: () => void;
}

const NudgeContext = createContext<NudgeContextValue>({ dismissForSession: () => {} });
export const useNudge = () => useContext(NudgeContext);

const PAGE_VISIT_THRESHOLD = 3;

export function NudgeProvider({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const pathname = usePathname();
  const [showBanner, setShowBanner] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pageVisits = useRef(0);

  useEffect(() => {
    if (isAuthenticated || dismissed) return;

    pageVisits.current += 1;
    if (pageVisits.current >= PAGE_VISIT_THRESHOLD) {
      const sessionDismissed = sessionStorage.getItem('dissipate_nudge_dismissed');
      if (!sessionDismissed) {
        setShowBanner(true);
      }
    }
  }, [pathname, isAuthenticated, dismissed]);

  const dismissForSession = useCallback(() => {
    setShowBanner(false);
    setDismissed(true);
    sessionStorage.setItem('dissipate_nudge_dismissed', '1');
  }, []);

  useEffect(() => {
    if (isAuthenticated) return;
    const visited = localStorage.getItem('dissipate_visited');
    if (visited) {
      const sessionDismissed = sessionStorage.getItem('dissipate_nudge_dismissed');
      if (!sessionDismissed) {
        setShowBanner(true);
      }
    }
    localStorage.setItem('dissipate_visited', '1');
  }, [isAuthenticated]);

  return (
    <NudgeContext.Provider value={{ dismissForSession }}>
      {showBanner && !isAuthenticated && (
        <div className="relative z-40 flex items-center justify-between gap-3 border-b border-[var(--border-primary)] bg-[var(--bg-card)] px-4 py-2">
          <p className="text-xs text-[var(--text-secondary)]">
            Enjoying Dissipate? Install the extension to unlock everything and protect your feed —
            on any platform, no account needed.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <DownloadExtensionButton size="sm" />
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
