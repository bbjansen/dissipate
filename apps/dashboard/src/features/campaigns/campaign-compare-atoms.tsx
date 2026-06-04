'use client';

import {
  THREAT_COLORS,
  THREAT_TEXT_CLASSES,
  PLATFORM_ICONS,
  formatRelativeTime,
  getThreatLevel,
} from './campaign.types';
import type { CampaignDto } from './campaign.types';
import { StatusBadge } from '@/shared/components/status-badge';

interface ConfidenceCompareBarProps {
  label: string;
  valueA: number;
  valueB: number;
  nameA: string;
  nameB: string;
}

export function ConfidenceCompareBar({
  label,
  valueA,
  valueB,
  nameA,
  nameB,
}: ConfidenceCompareBarProps) {
  const pctA = Math.round(valueA * 100);
  const pctB = Math.round(valueB * 100);
  const threatA = getThreatLevel(valueA);
  const threatB = getThreatLevel(valueB);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-content-secondary">{label}</span>
        <div className="flex items-center gap-3">
          <span className={`font-mono font-medium ${THREAT_TEXT_CLASSES[threatA]}`} title={nameA}>
            {pctA}%
          </span>
          <span className="text-content-muted">vs</span>
          <span className={`font-mono font-medium ${THREAT_TEXT_CLASSES[threatB]}`} title={nameB}>
            {pctB}%
          </span>
        </div>
      </div>
      <div className="flex gap-1">
        <div
          className="h-px flex-1 overflow-hidden rounded-full bg-gray-800"
          style={{ height: '1.5px' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${pctA}%`, backgroundColor: THREAT_COLORS[threatA] }}
          />
        </div>
        <div
          className="h-px flex-1 overflow-hidden rounded-full bg-gray-800"
          style={{ height: '1.5px' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${pctB}%`, backgroundColor: THREAT_COLORS[threatB] }}
          />
        </div>
      </div>
    </div>
  );
}

interface StatCompareProps {
  label: string;
  valueA: React.ReactNode;
  valueB: React.ReactNode;
}

export function StatCompare({ label, valueA, valueB }: StatCompareProps) {
  return (
    <div className="rounded-md bg-gray-800/40 px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted mb-2">
        {label}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="text-xs font-mono text-content">{valueA}</div>
        <div className="text-xs font-mono text-content">{valueB}</div>
      </div>
    </div>
  );
}

interface CampaignHeaderProps {
  campaign: CampaignDto;
  color: string;
}

export function CampaignHeader({ campaign, color }: CampaignHeaderProps) {
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`;
  const threatLevel = getThreatLevel(campaign.coordination_score);
  const scorePct = Math.round(campaign.coordination_score * 100);

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
        <h3 className="truncate text-xs font-bold text-content">{displayName}</h3>
        <StatusBadge status={campaign.status} />
      </div>
      <div className="flex items-center gap-3">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: THREAT_COLORS[threatLevel] }}
        />
        <span className={`text-lg font-bold tabular-nums ${THREAT_TEXT_CLASSES[threatLevel]}`}>
          {scorePct}%
        </span>
        <span className="text-xs text-content-muted">coordination</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {campaign.platforms.map((p) => (
          <span
            key={p}
            className="inline-flex items-center rounded bg-gray-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-400 ring-1 ring-gray-700"
          >
            {PLATFORM_ICONS[p.toLowerCase()] ?? p.slice(0, 2).toUpperCase()}
          </span>
        ))}
      </div>
      <div className="mt-2 text-xs text-content-muted">
        Last active {formatRelativeTime(campaign.last_activity_at)}
      </div>
    </div>
  );
}
