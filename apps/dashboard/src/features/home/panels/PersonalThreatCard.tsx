'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

type ExtensionState = 'detecting' | 'not-installed' | 'installed';

function useExtensionDetected() {
  const [state, setState] = useState<ExtensionState>('detecting');
  const stateRef = useRef<ExtensionState>('detecting');
  const [healthScore, setHealthScore] = useState<number | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (stateRef.current === 'detecting') setState('not-installed');
    }, 2000);

    function handleMessage(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type === 'dissipate:pong') {
        stateRef.current = 'installed';
        setState('installed');
        window.postMessage({ type: 'dissipate:request-data', scope: 'personal-dashboard' }, '*');
      }
      if (event.data?.type === 'dissipate:personal-data') {
        setHealthScore(event.data.payload?.feedHealthScore ?? null);
      }
    }

    window.addEventListener('message', handleMessage);
    window.postMessage({ type: 'dissipate:ping', version: '1.0' }, '*');

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', handleMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { state, healthScore };
}

export function PersonalThreatCard() {
  const { state, healthScore } = useExtensionDetected();

  return (
    <div className="h-full flex flex-col p-4">
      {state === 'detecting' && (
        <div className="flex-1 flex items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
        </div>
      )}

      {state === 'not-installed' && (
        <div className="flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                <svg
                  className="h-4 w-4 text-cyan-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Personal Threat Monitor
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Detect bots in your timeline and track suspicious accounts you interact with. All
              analysis runs locally on your device.
            </p>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-emerald-400 font-medium">
                Privacy-first — nothing leaves your browser
              </span>
            </div>
            <Link
              href="/shield"
              className="flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] w-full"
            >
              Get the Extension
            </Link>
          </div>
        </div>
      )}

      {state === 'installed' && (
        <div className="flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Your Feed Health
                </span>
              </div>
              <span className="text-[10px] text-emerald-400 font-medium">Extension Active</span>
            </div>

            {healthScore !== null ? (
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-4xl font-mono font-bold ${
                    healthScore >= 70
                      ? 'text-emerald-400'
                      : healthScore >= 40
                        ? 'text-amber-400'
                        : 'text-red-400'
                  }`}
                >
                  {healthScore}
                </span>
                <span className="text-xs text-[var(--text-muted)]">/ 100</span>
              </div>
            ) : (
              <div className="h-12 flex items-center">
                <span className="text-xs text-[var(--text-muted)]">Analyzing your feed...</span>
              </div>
            )}
          </div>

          <Link
            href="/radar"
            className="flex items-center justify-center gap-1 rounded-lg border border-[var(--border-primary)] px-3 py-1.5 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)] w-full mt-3"
          >
            View Personal Dashboard
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </Link>
        </div>
      )}
    </div>
  );
}
