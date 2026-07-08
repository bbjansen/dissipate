/* eslint-disable @typescript-eslint/no-unused-vars, max-lines, react/no-unescaped-entities -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from '@/shared/components/connect-x-button';
import { LucideIcon } from '@/shared/components/lucide-icon';
import { apiClient } from '@/shared/api/api.client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { RadarPageInner } from '@/features/radar/radar.page';

interface PersonalStats {
  total_observations: number;
  total_accounts: number;
  high_risk_accounts: number;
  campaigns_detected: number;
  top_narratives: { category: string; count: number }[];
  top_suspicious: { pseudonym: string; automation_score: number; coordination_score: number }[];
  sync_status: {
    last_synced_at: string | null;
    backfill_complete: boolean;
    error: string | null;
  };
}

function usePersonalStats() {
  return useQuery<PersonalStats>({
    queryKey: ['personal', 'stats'],
    queryFn: () => apiClient<PersonalStats>('/stats/personal'),
    retry: false,
    staleTime: 60_000,
    enabled: useAuthStore.getState().isAuthenticated,
  });
}

// ── Radar Icon ──────────────────────────────────────────────────────────────

function RadarIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none">
      <defs>
        <linearGradient
          id="radar-grad"
          x1="32"
          y1="0"
          x2="32"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.4" />
        </linearGradient>
        <filter id="radar-glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle
        cx="32"
        cy="32"
        r="28"
        stroke="url(#radar-grad)"
        strokeWidth="1.5"
        fill="none"
        filter="url(#radar-glow)"
      />
      <circle
        cx="32"
        cy="32"
        r="18"
        stroke="#3b82f6"
        strokeWidth="1"
        strokeOpacity="0.4"
        fill="none"
      />
      <circle
        cx="32"
        cy="32"
        r="8"
        stroke="#3b82f6"
        strokeWidth="1"
        strokeOpacity="0.3"
        fill="none"
      />
      <line x1="32" y1="32" x2="32" y2="6" stroke="#3b82f6" strokeWidth="1.5" strokeOpacity="0.6">
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 32 32"
          to="360 32 32"
          dur="4s"
          repeatCount="indefinite"
        />
      </line>
      <circle cx="32" cy="4" r="2" fill="#3b82f6" fillOpacity="0.8">
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 32 32"
          to="360 32 32"
          dur="4s"
          repeatCount="indefinite"
        />
      </circle>
      {/* Detected blips */}
      <circle cx="42" cy="20" r="2.5" fill="#ef4444" fillOpacity="0.8">
        <animate attributeName="opacity" values="0.8;0.3;0.8" dur="2s" repeatCount="indefinite" />
      </circle>
      <circle cx="22" cy="40" r="2" fill="#f59e0b" fillOpacity="0.7">
        <animate attributeName="opacity" values="0.7;0.2;0.7" dur="2.5s" repeatCount="indefinite" />
      </circle>
      <circle cx="45" cy="38" r="1.5" fill="#ef4444" fillOpacity="0.6">
        <animate attributeName="opacity" values="0.6;0.1;0.6" dur="3s" repeatCount="indefinite" />
      </circle>
    </svg>
  );
}

// ── Capability Card ─────────────────────────────────────────────────────────

function CapabilityCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="group flex gap-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5 transition-all duration-300 hover:border-blue-500/30 hover:bg-[var(--bg-card-hover)]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-primary)] text-blue-400 transition-colors group-hover:border-blue-500/30">
        {icon}
      </div>
      <div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

// ── Connect Landing ─────────────────────────────────────────────────────────

function ConnectLanding() {
  return (
    <div className="h-full overflow-y-auto">
      {/* Hero */}
      <div className="relative overflow-hidden border-b border-[var(--border-primary)]">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[500px] w-[800px] rounded-full bg-blue-500/[0.03] blur-[120px]" />
          <div className="absolute bottom-0 left-0 h-[300px] w-[400px] rounded-full bg-blue-500/[0.02] blur-[80px]" />
        </div>

        <div className="relative max-w-3xl mx-auto px-6 py-16 text-center">
          <div className="flex justify-center mb-8">
            <div className="relative">
              <RadarIcon className="h-24 w-24" />
              <div className="absolute inset-0 h-24 w-24 rounded-full bg-blue-500/10 blur-xl animate-[pulse-subtle_3s_ease-in-out_infinite]" />
            </div>
          </div>

          <h1 className="text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Threat Watcher
          </h1>
          <p className="mt-2 text-sm text-blue-400 font-semibold uppercase tracking-widest">
            Your Network. Monitored 24/7.
          </p>
          <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl mx-auto">
            Connect your X account and we'll continuously scan your network for emerging threats,
            coordinated campaigns, suspicious account changes, and manipulation patterns — even
            while you're offline.
          </p>

          {/* What we detect */}
          <div className="mt-8 grid grid-cols-4 gap-3 max-w-lg mx-auto">
            {[
              {
                label: 'Bot Swarms',
                icon: 'bot',
                color: 'text-red-400 bg-red-500/10 border-red-500/20',
              },
              {
                label: 'Campaigns',
                icon: 'target',
                color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
              },
              {
                label: 'Network Shifts',
                icon: 'shuffle',
                color: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
              },
              {
                label: 'Narrative Ops',
                icon: 'radio',
                color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
              },
            ].map((d) => (
              <div key={d.label} className={`rounded-lg border p-3 text-center ${d.color}`}>
                <LucideIcon name={d.icon} className="mx-auto h-5 w-5" />
                <p className="text-[10px] font-semibold mt-1">{d.label}</p>
              </div>
            ))}
          </div>

          {/* CTA */}
          <div className="mt-10">
            <ConnectXButton size="lg" />
            <p className="mt-3 text-[10px] text-[var(--text-muted)]">
              We analyze your public timeline and network graph. Your data powers collective threat
              detection.
            </p>
          </div>
        </div>
      </div>

      {/* How It Works */}
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="text-center mb-8">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400">
            How It Works
          </span>
        </div>

        <div className="grid grid-cols-3 gap-6">
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <div className="h-12 w-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                <span className="text-lg font-mono font-bold text-blue-400">1</span>
              </div>
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Connect</h3>
            <p className="text-xs text-[var(--text-muted)] mt-2 leading-relaxed">
              Sign in with X. We scan your recent timeline and map your network graph.
            </p>
          </div>
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <div className="h-12 w-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                <span className="text-lg font-mono font-bold text-blue-400">2</span>
              </div>
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Monitor</h3>
            <p className="text-xs text-[var(--text-muted)] mt-2 leading-relaxed">
              Our system watches for changes — new bot accounts, emerging campaigns, narrative
              shifts targeting you.
            </p>
          </div>
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <div className="h-12 w-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                <span className="text-lg font-mono font-bold text-blue-400">3</span>
              </div>
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Alert</h3>
            <p className="text-xs text-[var(--text-muted)] mt-2 leading-relaxed">
              Get notified when threats are detected. See exactly who's targeting your network and
              why.
            </p>
          </div>
        </div>
      </div>

      {/* Capabilities */}
      <div className="border-t border-[var(--border-primary)]">
        <div className="max-w-3xl mx-auto px-6 py-12">
          <div className="text-center mb-8">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400">
              What You'll See
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CapabilityCard
              icon={
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
                  />
                </svg>
              }
              title="Network Risk Map"
              description="See which accounts in your network have high automation or coordination scores. Track changes over time."
            />
            <CapabilityCard
              icon={
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                  />
                </svg>
              }
              title="Campaign Alerts"
              description="Get notified when accounts in your timeline are linked to detected coordinated campaigns."
            />
            <CapabilityCard
              icon={
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"
                  />
                </svg>
              }
              title="Narrative Tracking"
              description="Monitor which narratives are being pushed in your feed and how they change over time. Spot influence operations early."
            />
            <CapabilityCard
              icon={
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
                  />
                </svg>
              }
              title="Account Mutations"
              description="Detect when accounts you interact with suddenly change behavior — name swaps, posting pattern shifts, follower spikes."
            />
          </div>
        </div>
      </div>

      {/* Comparison with Extension */}
      <div className="border-t border-[var(--border-primary)]">
        <div className="max-w-3xl mx-auto px-6 py-12">
          <div className="text-center mb-8">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--text-muted)]">
              Two Layers of Protection
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Link
              href="/shield"
              className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03] p-6 transition-all hover:bg-emerald-500/[0.06] hover:border-emerald-500/30"
            >
              <div className="flex items-center gap-3 mb-3">
                <svg
                  className="h-5 w-5 text-emerald-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
                  />
                </svg>
                <span className="text-sm font-semibold text-emerald-400">Extension</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Real-time firewall. Blocks threats as you browse. Filters your feed. Runs locally.
              </p>
              <span className="inline-block mt-3 text-[10px] font-semibold text-emerald-400">
                Learn more →
              </span>
            </Link>
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/[0.05] p-6 ring-1 ring-blue-500/10">
              <div className="flex items-center gap-3 mb-3">
                <RadarIcon className="h-5 w-5" />
                <span className="text-sm font-semibold text-blue-400">Threat Watcher</span>
                <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[9px] font-bold text-blue-400">
                  YOU ARE HERE
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Background monitoring. Scans your network while you're away. Detects patterns and
                changes.
              </p>
              <span className="inline-block mt-3 text-[10px] font-semibold text-blue-400">
                Connect with X to start ↑
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom CTA */}
      <div className="border-t border-[var(--border-primary)]">
        <div className="max-w-3xl mx-auto px-6 py-12 text-center space-y-6">
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Know what's happening in your network — before it reaches you.
          </h2>
          <ConnectXButton size="lg" />
          <p className="text-[10px] text-[var(--text-muted)]">
            Tier 2 — your public timeline is analyzed server-side to power collective detection.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Active Dashboard ────────────────────────────────────────────────────────

function SyncingState({
  lastSynced,
  backfillComplete,
}: {
  lastSynced: string | null;
  backfillComplete: boolean;
}) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-center">
        <RadarIcon className="h-16 w-16" />
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">Scanning your network...</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {lastSynced
              ? `Last scan: ${new Date(lastSynced).toLocaleString()}`
              : 'Initial scan in progress — mapping your network'}
          </p>
          {!backfillComplete && lastSynced && (
            <p className="text-xs text-blue-400 mt-2">
              Building historical profile — gets richer over time
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ThreatDashboard({ stats }: { stats: PersonalStats }) {
  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <RadarIcon className="h-8 w-8" />
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Threat Watcher</h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {stats.sync_status.last_synced_at
                ? `Last scan: ${new Date(stats.sync_status.last_synced_at).toLocaleString()}`
                : 'Scanning...'}
              {!stats.sync_status.backfill_complete && ' | Building profile...'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-blue-500/10 border border-blue-500/20 px-3 py-1.5">
          <div className="h-2 w-2 rounded-full bg-blue-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          <span className="text-[10px] font-semibold text-blue-400">MONITORING</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Scanned
          </span>
          <p className="mt-2 text-2xl font-mono font-bold text-[var(--accent-primary)]">
            {stats.total_observations >= 1000
              ? `${(stats.total_observations / 1000).toFixed(1)}K`
              : stats.total_observations}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">tweets analyzed</p>
        </div>
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            In Network
          </span>
          <p className="mt-2 text-2xl font-mono font-bold text-[var(--text-primary)]">
            {stats.total_accounts}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">accounts tracked</p>
        </div>
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.03] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-red-400">
            High Risk
          </span>
          <p className="mt-2 text-2xl font-mono font-bold text-red-400">
            {stats.high_risk_accounts}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">flagged accounts</p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.03] p-5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
            Campaigns
          </span>
          <p className="mt-2 text-2xl font-mono font-bold text-amber-400">
            {stats.campaigns_detected}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">detected near you</p>
        </div>
      </div>

      {/* Suspicious Accounts */}
      {stats.top_suspicious.length > 0 && (
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] mb-4">
            Flagged Accounts in Your Network
          </h3>
          <div className="space-y-3">
            {stats.top_suspicious.map((a) => (
              <div key={a.pseudonym} className="flex items-center gap-3">
                <div className="h-2 w-2 rounded-full bg-red-400 shrink-0" />
                <span className="text-xs font-mono text-[var(--text-secondary)] flex-1">
                  {a.pseudonym.slice(0, 16)}...
                </span>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-[10px] text-[var(--text-muted)]">Auto</span>
                    <div className="h-1 w-12 rounded-full bg-[var(--bg-subtle)] mt-0.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-red-400"
                        style={{ width: `${a.automation_score * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[var(--text-muted)]">Coord</span>
                    <div className="h-1 w-12 rounded-full bg-[var(--bg-subtle)] mt-0.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${a.coordination_score * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Narratives */}
      {stats.top_narratives.length > 0 && (
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] mb-4">
            Active Narratives
          </h3>
          <div className="space-y-3">
            {stats.top_narratives.map((n) => (
              <div key={n.category} className="flex items-center gap-3">
                <span className="text-xs text-[var(--text-secondary)] flex-1">{n.category}</span>
                <div className="h-1.5 w-24 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-purple-400"
                    style={{ width: `${Math.min(n.count * 5, 100)}%` }}
                  />
                </div>
                <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right">
                  {n.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Extension cross-link */}
      <Link
        href="/shield"
        className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03] p-5 transition-colors hover:bg-emerald-500/[0.06]"
      >
        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Want real-time protection?
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Install the extension for a live firewall that blocks threats as you browse
          </p>
        </div>
        <svg
          className="h-4 w-4 text-emerald-400 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
      </Link>

      {/* Sync error */}
      {stats.sync_status.error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.03] p-4">
          <p className="text-xs text-red-400">
            Scan error: {stats.sync_status.error}.{' '}
            <button className="underline">Reconnect with X</button>
          </p>
        </div>
      )}
    </div>
  );
}

// ── Page Root ───────────────────────────────────────────────────────────────

export default function PersonalPage() {
  const { isAuthenticated, isLoading } = useAuthStore();
  const { data: stats, isLoading: statsLoading } = usePersonalStats();

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <RadarIcon className="h-12 w-12" />
      </div>
    );
  }

  if (!isAuthenticated) return <ConnectLanding />;

  if (statsLoading || !stats) {
    return <SyncingState lastSynced={null} backfillComplete={false} />;
  }

  if (stats.total_observations === 0) {
    return (
      <SyncingState
        lastSynced={stats.sync_status.last_synced_at}
        backfillComplete={stats.sync_status.backfill_complete}
      />
    );
  }

  return <RadarPageInner />;
}
