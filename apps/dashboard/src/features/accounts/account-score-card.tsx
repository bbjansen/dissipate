/* eslint-disable @typescript-eslint/no-unused-vars, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RadialBarChart, RadialBar, ResponsiveContainer } from 'recharts';
import clsx from 'clsx';
import type { Account } from './account.types';
import {
  getScoreTier,
  TIER_CONFIG,
  truncateHash,
  formatRelativeTime,
  getThreatLevel,
  THREAT_COLORS,
  PLATFORM_BADGES,
  getRiskSummary,
} from './account.types';

interface Props {
  account: Account;
}

const TIER_DESCRIPTIONS: Record<string, string> = {
  watcher: 'Minimal risk signals. Account appears organic with no significant anomalies.',
  scout: 'Low-level anomalies detected. Some behavioral signals warrant monitoring.',
  hunter: 'Elevated risk indicators. Account shows patterns consistent with suspicious activity.',
  sentinel: 'High-risk account. Strong automation or coordination signals detected.',
  guardian: 'Critical threat level. Account exhibits definitive bot or coordinated behavior.',
};

interface GaugeProps {
  value: number;
  label: string;
  trailColor: string;
}

/** Map a 0-1 score to a differentiated color ramp. */
function scoreColor(v: number): string {
  if (v >= 0.85) return '#dc2626';
  if (v >= 0.7) return '#ef4444';
  if (v >= 0.5) return '#f97316';
  if (v >= 0.3) return '#eab308';
  return '#22c55e';
}

function ScoreGauge({ value, label, trailColor }: GaugeProps) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const adaptiveColor = scoreColor(safeValue);
  const data = [{ value: safeValue * 100, fill: adaptiveColor }];
  const tier =
    safeValue >= 0.85
      ? 'Critical'
      : safeValue >= 0.7
        ? 'High'
        : safeValue >= 0.5
          ? 'Elevated'
          : safeValue >= 0.3
            ? 'Moderate'
            : 'Low';
  const tierColor =
    safeValue >= 0.85
      ? 'text-red-500'
      : safeValue >= 0.7
        ? 'text-red-400'
        : safeValue >= 0.5
          ? 'text-orange-400'
          : safeValue >= 0.3
            ? 'text-yellow-400'
            : 'text-emerald-400';
  const isCritical = safeValue >= 0.85;

  return (
    <div
      className={clsx(
        'flex flex-col items-center rounded-xl p-4 bg-white/[0.02] hover:bg-white/[0.04] transition-colors'
      )}
    >
      <div className="relative h-40 w-40">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            innerRadius="65%"
            outerRadius="100%"
            data={data}
            startAngle={200}
            endAngle={-20}
            barSize={14}
          >
            <RadialBar background={{ fill: trailColor }} dataKey="value" cornerRadius={8} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
          <span
            className="font-mono tabular-nums text-3xl font-bold text-content"
            style={isCritical ? { textShadow: '0 0 12px rgba(220,38,38,0.5)' } : undefined}
          >
            {safeValue.toFixed(2)}
          </span>
          <span className={clsx('mt-0.5 text-xs font-semibold', tierColor)}>{tier}</span>
        </div>
      </div>
      <span className="mt-2 text-xs font-medium text-content-secondary">{label}</span>
    </div>
  );
}

function formatPlatformLabel(p: string): string {
  return p.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AccountScoreCard({ account }: Props) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const maxScore = Math.max(account.automation_score ?? 0, account.coordination_score ?? 0);
  const tier = getScoreTier(maxScore);
  const tierInfo = TIER_CONFIG[tier];
  const tierDesc = TIER_DESCRIPTIONS[tier];
  const threat = getThreatLevel(account);
  const threatColors = THREAT_COLORS[threat];
  const badge = PLATFORM_BADGES[account.platform] ?? {
    bg: 'bg-gray-800',
    text: 'text-content',
    dot: 'bg-gray-500',
  };
  const risk = getRiskSummary(account);
  const fullPseudonym = account.pseudonym ?? account.platform_author_id;

  function handleCopyPseudonym() {
    navigator.clipboard
      .writeText(fullPseudonym)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        // Clipboard write failed (e.g. permissions denied)
      });
  }

  return (
    <div className="space-y-4">
      {/* Header section */}
      <div className="space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <span className="font-mono text-lg font-bold text-content">
              {truncateHash(fullPseudonym)}
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                  badge.bg,
                  badge.text
                )}
              >
                <span className={clsx('inline-block h-1.5 w-1.5 rounded-full', badge.dot)} />
                {formatPlatformLabel(account.platform)}
              </span>
              <span className="text-xs text-content-muted">/</span>
              <span
                className="truncate font-mono text-xs text-content-muted"
                title={account.platform_author_id}
              >
                {truncateHash(account.platform_author_id)}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span
              className={clsx(
                'inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider',
                tierInfo.cls
              )}
              title={tierDesc}
            >
              {tierInfo.label}
            </span>
            <span className="max-w-[180px] text-right text-[10px] leading-tight text-content-muted">
              {tierDesc}
            </span>
          </div>
        </div>

        {/* Pseudonym copyable field */}
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-border/50 bg-gray-800/40 px-3 py-2">
          <svg
            className="h-3.5 w-3.5 flex-shrink-0 text-content-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
            />
          </svg>
          <span
            className="flex-1 truncate font-mono text-xs text-content-secondary"
            title={fullPseudonym}
          >
            {fullPseudonym}
          </span>
          <button
            onClick={handleCopyPseudonym}
            className="flex-shrink-0 rounded px-1.5 py-0.5 text-[10px] text-content-muted transition-colors hover:bg-gray-700 hover:text-white"
            title="Copy pseudonym"
          >
            {copied ? (
              <svg
                className="h-3.5 w-3.5 text-emerald-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
            )}
          </button>
        </div>

        {/* Score Gauges */}
        <div className="grid grid-cols-2 gap-4">
          <ScoreGauge
            value={account.automation_score ?? 0}
            label="Automation Score"
            trailColor="#350a0a"
          />
          <ScoreGauge
            value={account.coordination_score ?? 0}
            label="Coordination Score"
            trailColor="#042f2e"
          />
        </div>

        {/* Metadata Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <svg
                className="h-3 w-3 text-content-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider text-content-muted">
                Observations
              </span>
            </div>
            <p className="mt-0.5 font-mono tabular-nums text-xs font-semibold text-content">
              {account.observation_count.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <svg
                className="h-3 w-3 text-content-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider text-content-muted">
                Bot Score
              </span>
            </div>
            <p className="mt-0.5 font-mono tabular-nums text-xs font-semibold text-content">
              {(Number.isFinite(account.bot_score) ? account.bot_score : 0).toFixed(2)}
            </p>
          </div>
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <svg
                className="h-3 w-3 text-content-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider text-content-muted">
                First Seen
              </span>
            </div>
            <p className="mt-0.5 text-xs text-content">
              {formatRelativeTime(account.first_seen_at)}
            </p>
          </div>
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <svg
                className="h-3 w-3 text-content-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider text-content-muted">
                Last Seen
              </span>
            </div>
            <p className="mt-0.5 text-xs text-content">
              {formatRelativeTime(account.last_seen_at)}
            </p>
          </div>
        </div>

        {/* View in Network button */}
        <div className="mt-4">
          <button
            onClick={() => router.push(`/network?highlight=${account.platform_author_id}`)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-gray-800/50 px-4 py-2 text-xs text-content transition-colors hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
              />
            </svg>
            View in Network
          </button>
        </div>
      </div>

      {/* Risk Assessment Summary */}
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <div
            className={clsx(
              'rounded-lg px-3 py-1.5 text-xs font-bold',
              threat === 'critical' && 'bg-red-900/40 text-red-300',
              threat === 'elevated' && 'bg-amber-900/40 text-amber-300',
              threat === 'moderate' && 'bg-yellow-900/40 text-yellow-300',
              threat === 'low' && 'bg-emerald-900/40 text-emerald-300'
            )}
          >
            {risk.label}
          </div>
          <p className="text-xs leading-relaxed text-content-secondary">{risk.description}</p>
        </div>
      </div>
    </div>
  );
}
