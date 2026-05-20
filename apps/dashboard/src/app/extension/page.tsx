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

function useExtensionDetection() {
  const [state, setState] = useState<ExtensionState>('detecting');
  const [data, setData] = useState<LocalAnalysis | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (state === 'detecting') setState('not-installed');
    }, 2500);

    function handleMessage(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type === 'dissipate:pong') {
        setState('installed');
        window.postMessage({ type: 'dissipate:request-data', scope: 'personal-dashboard' }, '*');
      }
      if (event.data?.type === 'dissipate:personal-data') {
        setData(event.data.payload as LocalAnalysis);
      }
    }

    window.addEventListener('message', handleMessage);
    window.postMessage({ type: 'dissipate:ping', version: '1.0' }, '*');

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', handleMessage);
    };
  }, [state]);

  return { state, data };
}

// ── Shield Animation ────────────────────────────────────────────────────────

function ShieldIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none">
      <defs>
        <linearGradient id="shield-grad" x1="32" y1="0" x2="32" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#0891b2" stopOpacity="0.4" />
        </linearGradient>
        <filter id="shield-glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <path
        d="M32 4L8 16v16c0 14.4 10.24 27.84 24 32 13.76-4.16 24-17.6 24-32V16L32 4z"
        stroke="url(#shield-grad)" strokeWidth="2" fill="none" filter="url(#shield-glow)"
      />
      <path d="M24 32l5.5 5.5L40 26" stroke="#06b6d4" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Feature Card ────────────────────────────────────────────────────────────

function FeatureCard({ icon, title, description, tag }: {
  icon: React.ReactNode;
  title: string;
  description: string;
  tag?: string;
}) {
  return (
    <div className="group relative rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5 transition-all duration-300 hover:border-cyan-500/30 hover:bg-[var(--bg-card-hover)]">
      {tag && (
        <span className="absolute -top-2.5 right-4 rounded-full bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-cyan-400">
          {tag}
        </span>
      )}
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-primary)] text-cyan-400 transition-colors group-hover:border-cyan-500/30">
          {icon}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
          <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  );
}

// ── Threat Type Badge ───────────────────────────────────────────────────────

function ThreatBadge({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${color}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

// ── Install Page ────────────────────────────────────────────────────────────

function InstallPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return (
    <div className="h-full overflow-y-auto">
      {/* Hero */}
      <div className="relative overflow-hidden border-b border-[var(--border-primary)]">
        {/* Background effects */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[500px] w-[800px] rounded-full bg-cyan-500/[0.03] blur-[120px]" />
          <div className="absolute bottom-0 right-0 h-[300px] w-[400px] rounded-full bg-cyan-500/[0.02] blur-[80px]" />
        </div>

        <div className="relative max-w-3xl mx-auto px-6 py-16 text-center">
          <div className="flex justify-center mb-8">
            <div className="relative">
              <ShieldIcon className="h-20 w-20 animate-[pulse-subtle_3s_ease-in-out_infinite]" />
              <div className="absolute inset-0 h-20 w-20 rounded-full bg-cyan-500/10 blur-xl animate-[pulse-subtle_3s_ease-in-out_infinite]" />
            </div>
          </div>

          <h1 className="text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Your Social Media Firewall
          </h1>
          <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl mx-auto">
            Real-time protection against bots, scams, coordinated attacks, propaganda, and malicious actors.
            All analysis runs locally on your device — nothing leaves your browser.
          </p>

          {/* Threat types */}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <ThreatBadge label="Bot Networks" color="bg-red-500/10 text-red-400" />
            <ThreatBadge label="Scams" color="bg-amber-500/10 text-amber-400" />
            <ThreatBadge label="Phishing" color="bg-orange-500/10 text-orange-400" />
            <ThreatBadge label="Propaganda" color="bg-purple-500/10 text-purple-400" />
            <ThreatBadge label="State Actors" color="bg-rose-500/10 text-rose-400" />
            <ThreatBadge label="Coordinated Attacks" color="bg-blue-500/10 text-blue-400" />
            <ThreatBadge label="Malware" color="bg-red-500/10 text-red-400" />
            <ThreatBadge label="Data Leaks" color="bg-yellow-500/10 text-yellow-400" />
          </div>

          {/* CTA */}
          <div className="mt-10 flex flex-col items-center gap-3">
            <a
              href="https://chrome.google.com/webstore"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-bold text-white transition-all hover:bg-cyan-400 active:scale-[0.98] shadow-lg shadow-cyan-500/20"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
              </svg>
              Add to Chrome — It's Free
            </a>
            <span className="text-[10px] text-[var(--text-muted)]">Chrome, Edge, Brave, and all Chromium browsers</span>
          </div>
        </div>
      </div>

      {/* Features Grid */}
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="text-center mb-8">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400">What You Get</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FeatureCard
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" /></svg>}
            title="Real-Time Threat Detection"
            description="Flags bots, scams, phishing links, and coordinated manipulation as they appear in your timeline. Instant alerts."
          />
          <FeatureCard
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z" /></svg>}
            title="Smart Feed Filtering"
            description="Automatically hide spam, scam accounts, and malicious content from your timeline. Configurable sensitivity and whitelist controls."
            tag="Power Tool"
          />
          <FeatureCard
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" /></svg>}
            title="Notification Alerts"
            description="Get warned instantly when you interact with flagged accounts, click suspicious links, or encounter coordinated campaigns."
          />
          <FeatureCard
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5" /></svg>}
            title="Feed Health Dashboard"
            description="See your personal threat landscape — feed health score, bots detected, narrative exposure, and suspicious interaction tracking."
          />
          <FeatureCard
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" /></svg>}
            title="Account Risk Badges"
            description="See risk scores overlaid directly on profiles and tweets. Know at a glance who's suspicious before you engage."
            tag="Coming Soon"
          />
          <FeatureCard
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>}
            title="100% Private by Default"
            description="All analysis runs locally in your browser. No data sent anywhere. No account required. Upgrade to Tier 2 only if you choose."
          />
        </div>
      </div>

      {/* Privacy Section */}
      <div className="border-t border-[var(--border-primary)]">
        <div className="max-w-3xl mx-auto px-6 py-12">
          <div className="text-center mb-8">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">Privacy Architecture</span>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03] p-5 text-center">
              <div className="flex justify-center mb-3">
                <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <div className="h-3 w-3 rounded-full bg-emerald-400" />
                </div>
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Tier 1</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mt-1">Local Only</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-2 leading-relaxed">Nothing leaves your device. Ever. No account needed.</p>
              <p className="text-[10px] font-semibold text-emerald-400 mt-3">Default</p>
            </div>
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.03] p-5 text-center">
              <div className="flex justify-center mb-3">
                <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                  <div className="h-3 w-3 rounded-full bg-blue-400" />
                </div>
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Tier 2</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-400 mt-1">Server Sync</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-2 leading-relaxed">Pseudonymized data syncs. Earn tokens. Get enriched insights.</p>
              <p className="text-[10px] font-semibold text-blue-400 mt-3">Opt-in</p>
            </div>
            <div className="rounded-xl border border-purple-500/20 bg-purple-500/[0.03] p-5 text-center">
              <div className="flex justify-center mb-3">
                <div className="h-10 w-10 rounded-full bg-purple-500/10 flex items-center justify-center">
                  <div className="h-3 w-3 rounded-full bg-purple-400" />
                </div>
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Tier 3</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-purple-400 mt-1">Anonymous</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-2 leading-relaxed">Cryptographic aggregation. Maximum privacy + collective benefit.</p>
              <p className="text-[10px] font-semibold text-purple-400 mt-3">Opt-in</p>
            </div>
          </div>
        </div>
      </div>

      {/* Gamification Teaser */}
      <div className="border-t border-[var(--border-primary)]">
        <div className="max-w-3xl mx-auto px-6 py-12">
          <div className="text-center mb-8">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">Earn While You Protect</span>
          </div>

          <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
            <div className="flex items-center gap-8 justify-center">
              {[
                { rank: 'Watcher', score: '0.0', color: 'text-gray-400 border-gray-500/30' },
                { rank: 'Scout', score: '0.2', color: 'text-blue-400 border-blue-500/30' },
                { rank: 'Hunter', score: '0.4', color: 'text-cyan-400 border-cyan-500/30' },
                { rank: 'Sentinel', score: '0.6', color: 'text-amber-400 border-amber-500/30' },
                { rank: 'Guardian', score: '0.8', color: 'text-emerald-400 border-emerald-500/30' },
              ].map((r, i) => (
                <div key={r.rank} className="flex flex-col items-center gap-2">
                  <div className={`h-10 w-10 rounded-full border-2 ${r.color.split(' ')[1]} flex items-center justify-center`}>
                    <span className={`text-xs font-bold ${r.color.split(' ')[0]}`}>{r.score}</span>
                  </div>
                  <span className={`text-[10px] font-semibold ${r.color.split(' ')[0]}`}>{r.rank}</span>
                  {i < 4 && <span className="text-[8px] text-[var(--text-muted)]">→</span>}
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-[var(--text-secondary)] mt-6">
              Contribute to collective detection, earn proof-of-contribution tokens, and climb the ranks.
              Higher ranks unlock advanced analytics, campaign review authority, and premium features.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom CTA */}
      <div className="border-t border-[var(--border-primary)]">
        <div className="max-w-3xl mx-auto px-6 py-12 text-center space-y-6">
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Stop scrolling blind. Start seeing threats.
          </h2>

          <div className="flex flex-col items-center gap-4">
            <a
              href="https://chrome.google.com/webstore"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-bold text-white transition-all hover:bg-cyan-400 active:scale-[0.98] shadow-lg shadow-cyan-500/20"
            >
              Add to Chrome — It's Free
            </a>

            {!isAuthenticated && (
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-[var(--text-muted)]">or</span>
                <ConnectXButton size="sm" />
                <span className="text-[10px] text-[var(--text-muted)]">for server-side analysis</span>
              </div>
            )}
          </div>

          <div className="flex justify-center gap-6 pt-4">
            <div className="flex items-center gap-1.5">
              <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-[var(--text-muted)]">No data collected</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-[var(--text-muted)]">No tracking</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-[var(--text-muted)]">Open source</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Active Extension Dashboard ──────────────────────────────────────────────

function ActiveDashboard({ data }: { data: LocalAnalysis }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldIcon className="h-8 w-8" />
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Extension Dashboard</h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {data.observationCount} observations | v{data.extensionVersion} | Last: {new Date(data.analysisTimestamp).toLocaleTimeString()}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5">
          <div className="h-2 w-2 rounded-full bg-emerald-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          <span className="text-[10px] font-semibold text-emerald-400">ACTIVE — Tier {data.tier}</span>
        </div>
      </div>

      {/* Health Cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Feed Health</span>
          <p className={`mt-3 text-4xl font-mono font-bold ${
            data.feedHealthScore >= 70 ? 'text-emerald-400' : data.feedHealthScore >= 40 ? 'text-amber-400' : 'text-red-400'
          }`}>{data.feedHealthScore}<span className="text-lg text-[var(--text-muted)]">/100</span></p>
          <div className="mt-3 h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                data.feedHealthScore >= 70 ? 'bg-emerald-400' : data.feedHealthScore >= 40 ? 'bg-amber-400' : 'bg-red-400'
              }`}
              style={{ width: `${data.feedHealthScore}%` }}
            />
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Threats Blocked</span>
          <p className="mt-3 text-4xl font-mono font-bold text-red-400">{data.botsDetected}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-2">bots + scams in your feed</p>
        </div>
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Flagged Interactions</span>
          <p className="mt-3 text-4xl font-mono font-bold text-amber-400">{data.suspiciousInteractions}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-2">risky accounts contacted</p>
        </div>
      </div>

      {/* Narratives */}
      {data.narrativeExposure.length > 0 && (
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] mb-4">Narrative Exposure</h3>
          <div className="space-y-3">
            {data.narrativeExposure.map((n) => (
              <div key={n.category} className="flex items-center gap-3">
                <span className="text-xs text-[var(--text-secondary)] flex-1">{n.category}</span>
                <div className="h-1.5 w-24 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div className="h-full rounded-full bg-purple-400" style={{ width: `${Math.min(n.count * 5, 100)}%` }} />
                </div>
                <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right">{n.count}</span>
                <span className={`text-xs ${
                  n.trend === 'rising' ? 'text-red-400' : n.trend === 'falling' ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                }`}>
                  {n.trend === 'rising' ? '↑' : n.trend === 'falling' ? '↓' : '→'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cross-links */}
      {!isAuthenticated && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.03] p-6 text-center space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            Connect with X to compare your local data with collective intelligence.
          </p>
          <ConnectXButton size="md" />
        </div>
      )}

      {isAuthenticated && (
        <Link
          href="/personal"
          className="flex items-center justify-between rounded-xl border border-blue-500/20 bg-blue-500/[0.03] p-5 transition-colors hover:bg-blue-500/[0.06]"
        >
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Server-Enhanced Analysis</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Compare your local data with collective intelligence</p>
          </div>
          <svg className="h-4 w-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </Link>
      )}
    </div>
  );
}

// ── Page Root ───────────────────────────────────────────────────────────────

export default function ExtensionPage() {
  const { state, data } = useExtensionDetection();

  if (state === 'detecting') {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <ShieldIcon className="h-12 w-12 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          <p className="text-sm text-[var(--text-secondary)]">Detecting extension...</p>
        </div>
      </div>
    );
  }

  if (state === 'not-installed') return <InstallPage />;
  if (data) return <ActiveDashboard data={data} />;

  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <ShieldIcon className="h-12 w-12 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
        <p className="text-sm text-[var(--text-secondary)]">Loading local analysis...</p>
      </div>
    </div>
  );
}
