'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from '@/shared/components/ConnectXButton';
import Link from 'next/link';

type ExtensionState = 'detecting' | 'not-installed' | 'installed';

interface LocalAnalysis {
  feedHealthScore: number;
  botsDetected: number;
  suspiciousInteractions: number;
  narrativeExposure: { category: string; count: number; trend: 'rising' | 'stable' | 'falling' }[];
  observationCount: number;
  extensionVersion: string;
  tier: 1 | 2 | 3;
  analysisTimestamp: string;
}

// Extension ID — find at chrome://extensions after loading the extension
const EXTENSION_ID = process.env.NEXT_PUBLIC_EXTENSION_ID ?? 'fclijlpjnnbkblfdccahiebpmlmklahe';

function useExtensionDetection() {
  const [state, setState] = useState<ExtensionState>('detecting');
  const [data, setData] = useState<LocalAnalysis | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function detect() {
      // Method 1: Try chrome.runtime.sendMessage if we have an extension ID
      if (EXTENSION_ID && typeof window !== 'undefined' && (window as any).chrome?.runtime?.sendMessage) {
        try {
          const chrome = (window as any).chrome;
          const response = await new Promise<any>((resolve) => {
            chrome.runtime.sendMessage(EXTENSION_ID, { type: 'dissipate:ping' }, (r: any) => {
              resolve(chrome.runtime.lastError ? null : r);
            });
          });

          if (!cancelled && response?.type === 'dissipate:pong') {
            setState('installed');

            // Request data
            const dataResponse = await new Promise<any>((resolve) => {
              chrome.runtime.sendMessage(
                EXTENSION_ID,
                { type: 'dissipate:request-data', scope: 'personal-dashboard' },
                (r: any) => resolve(r),
              );
            });

            if (!cancelled && dataResponse?.type === 'dissipate:personal-data') {
              setData(dataResponse.payload as LocalAnalysis);
            }
            return;
          }
        } catch { /* fall through to method 2 */ }
      }

      // Method 2: Check for web-accessible resource (works without knowing extension ID)
      if (EXTENSION_ID) {
        try {
          const iconUrl = `chrome-extension://${EXTENSION_ID}/icons/icon-16.png`;
          const img = new Image();
          const loaded = await new Promise<boolean>((resolve) => {
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
            img.src = iconUrl;
          });
          if (!cancelled && loaded) {
            setState('installed');
            return;
          }
        } catch { /* fall through */ }
      }

      // Not detected
      if (!cancelled) setState('not-installed');
    }

    detect();

    // Timeout fallback
    const timeout = setTimeout(() => {
      if (!cancelled && state === 'detecting') setState('not-installed');
    }, 3000);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [state]);

  return { state, data };
}

function PrivacyTiers() {
  return (
    <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
      <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Your Data, Your Rules</h3>
      <div className="space-y-4">
        <div className="flex gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Tier 1: Local Only</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Everything stays on your device. No account required. No data leaves your browser.</p>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/10">
            <div className="h-2.5 w-2.5 rounded-full bg-blue-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Tier 2: Server Sync</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Pseudonymized data syncs to help detect coordinated campaigns. Earn tokens. Requires X connect.</p>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-500/10">
            <div className="h-2.5 w-2.5 rounded-full bg-purple-400" />
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Tier 3: Anonymous Contribution</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Aggregated signals using cryptographic thresholding. Maximum privacy + maximum collective benefit.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function InstallPrompt() {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="max-w-lg text-center space-y-8">
        <div className="flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
            <svg className="h-10 w-10 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
            </svg>
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Local Threat Analysis</h1>
          <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
            Install the Dissipate browser extension for real-time, on-device threat detection.
            Everything runs locally — your data never leaves your browser.
          </p>
        </div>

        <div className="flex justify-center gap-3">
          <a
            href="https://chrome.google.com/webstore"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-emerald-400 active:scale-[0.98]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
            </svg>
            Install Extension
          </a>
        </div>

        <div className="pt-4 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-4 py-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-medium text-emerald-400">All analysis runs locally on your device</span>
          </div>
        </div>

        <PrivacyTiers />
      </div>
    </div>
  );
}

function LocalDashboard({ data }: { data: LocalAnalysis }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">Local Threat Analysis</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Last analyzed: {new Date(data.analysisTimestamp).toLocaleString()} | {data.observationCount} observations | v{data.extensionVersion}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5">
          <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-medium text-emerald-400">Extension Active — Tier {data.tier}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
          <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Feed Health</span>
          <p className={`mt-2 text-3xl font-mono font-bold ${
            data.feedHealthScore >= 70 ? 'text-emerald-400' : data.feedHealthScore >= 40 ? 'text-amber-400' : 'text-red-400'
          }`}>{data.feedHealthScore}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">out of 100</p>
        </div>
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
          <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Bots Detected</span>
          <p className="mt-2 text-3xl font-mono font-bold text-red-400">{data.botsDetected}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">in your timeline</p>
        </div>
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
          <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Suspicious Interactions</span>
          <p className="mt-2 text-3xl font-mono font-bold text-amber-400">{data.suspiciousInteractions}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">accounts flagged</p>
        </div>
      </div>

      {data.narrativeExposure.length > 0 && (
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Narratives in Your Feed</h3>
          <div className="space-y-2">
            {data.narrativeExposure.map((n) => (
              <div key={n.category} className="flex items-center justify-between">
                <span className="text-xs text-[var(--text-secondary)]">{n.category}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-[var(--text-primary)]">{n.count}</span>
                  <span className={`text-[10px] ${
                    n.trend === 'rising' ? 'text-red-400' : n.trend === 'falling' ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                  }`}>
                    {n.trend === 'rising' ? '↑' : n.trend === 'falling' ? '↓' : '→'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connect with X nudge */}
      {!isAuthenticated && (
        <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-5 text-center space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            Connect with X to compare your local data with collective intelligence and unlock server-enriched analysis.
          </p>
          <ConnectXButton size="md" />
        </div>
      )}

      {/* Link to /personal if authenticated */}
      {isAuthenticated && (
        <Link
          href="/personal"
          className="flex items-center justify-between rounded-lg border border-blue-500/20 bg-blue-500/5 p-4 transition-colors hover:bg-blue-500/10"
        >
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Server-Enhanced Analysis</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">View your X account analysis with collective intelligence enrichment</p>
          </div>
          <svg className="h-4 w-4 text-blue-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </Link>
      )}
    </div>
  );
}

export default function ExtensionPage() {
  const { state, data } = useExtensionDetection();

  if (state === 'detecting') {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          <p className="text-sm text-[var(--text-secondary)]">Detecting extension...</p>
        </div>
      </div>
    );
  }

  if (state === 'not-installed') return <InstallPrompt />;
  if (data) return <LocalDashboard data={data} />;

  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        <p className="text-sm text-[var(--text-secondary)]">Loading local analysis data...</p>
      </div>
    </div>
  );
}
