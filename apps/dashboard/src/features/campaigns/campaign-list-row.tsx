/* eslint-disable @typescript-eslint/no-unused-vars, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useRouter } from 'next/navigation';
import { StatusBadge } from '@/shared/components/status-badge';
import { CampaignScoreTrend } from './campaign-score-trend';
import type { CampaignListItemDto } from './campaign.types';
import {
  getThreatLevel,
  THREAT_BORDER_CLASSES,
  THREAT_TEXT_CLASSES,
  PLATFORM_ICONS,
  getPlatformBadge,
} from './campaign.types';
import { relativeTime, absoluteTime } from '@/shared/utils/time';

interface Props {
  campaign: CampaignListItemDto;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  bookmarked?: boolean;
  onToggleBookmark?: (id: string) => void;
  bulkMode?: boolean;
}

/** Circular gauge that renders a coordination score as a ring + percentage. */
function gaugeColor(score: number): { ring: string; track: string; glow?: string } {
  if (score >= 0.85)
    return { ring: '#dc2626', track: 'rgba(220,38,38,0.15)', glow: '0 0 8px rgba(220,38,38,0.4)' };
  if (score >= 0.7) return { ring: '#ef4444', track: 'rgba(239,68,68,0.15)' };
  if (score >= 0.5) return { ring: '#f97316', track: 'rgba(249,115,22,0.15)' };
  if (score >= 0.3) return { ring: '#eab308', track: 'rgba(234,179,8,0.15)' };
  return { ring: '#22c55e', track: 'rgba(34,197,94,0.15)' };
}

function ScoreGauge({ score, className }: { score: number; className?: string }) {
  const pct = Math.round(score * 100);
  const radius = 22;
  const stroke = 4;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - score * circumference;
  const c = gaugeColor(score);

  return (
    <div className={`relative flex items-center justify-center ${className ?? ''}`}>
      <svg width={56} height={56} viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={radius} fill="none" stroke={c.track} strokeWidth={stroke} />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={c.ring}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 28 28)"
          className="transition-all duration-700"
          style={c.glow ? { filter: `drop-shadow(${c.glow})` } : undefined}
        />
      </svg>
      <span
        className="absolute text-xs font-extrabold font-mono tabular-nums"
        style={{ color: c.ring }}
      >
        {pct}
      </span>
    </div>
  );
}

export function CampaignListRow({
  campaign,
  selected,
  onToggleSelect,
  bookmarked,
  onToggleBookmark,
  bulkMode,
}: Props) {
  const router = useRouter();
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`;
  const threatLevel = getThreatLevel(campaign.coordination_score);
  const borderClass = THREAT_BORDER_CLASSES[threatLevel];

  const trendScores = [
    campaign.confidence_structural,
    campaign.confidence_temporal,
    campaign.confidence_content,
    campaign.confidence_behavioral,
  ].filter((v): v is number => v != null);

  return (
    <div
      className={`group relative w-full rounded-xl border-l-4 bg-white/[0.02] transition-all hover:bg-white/[0.04] hover:shadow-lg hover:shadow-black/20 hover:-translate-y-px ${borderClass}`}
    >
      {/* Checkbox overlay -- only visible in bulk mode */}
      {bulkMode && onToggleSelect && (
        <div className="absolute left-3 top-3 z-10">
          <input
            type="checkbox"
            aria-label={`Select ${displayName}`}
            checked={selected ?? false}
            onChange={(e) => {
              e.stopPropagation();
              onToggleSelect(campaign.campaign_id);
            }}
            className="h-4 w-4 cursor-pointer rounded border-gray-600 bg-gray-800 text-cyan-500 accent-cyan-500 focus:ring-cyan-500/50 focus:ring-offset-0"
          />
        </div>
      )}

      <button
        aria-label={displayName}
        onClick={() => router.push(`/campaigns/${campaign.campaign_id}`)}
        className="w-full text-left focus:outline-none focus:ring-2 focus:ring-cyan-500/50 rounded-xl p-4"
      >
        {/* ---- Top section: name, status, score gauge ---- */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2.5">
              {bookmarked && (
                <svg
                  className="h-4 w-4 shrink-0 text-amber-400"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
                </svg>
              )}
              <h3 className="truncate text-xs font-bold text-content group-hover:text-cyan-50">
                {displayName}
              </h3>
              <StatusBadge status={campaign.status} />
            </div>
          </div>

          {/* Score gauge + sparkline */}
          <div className="flex items-center gap-3 shrink-0">
            <CampaignScoreTrend scores={trendScores} />
            <ScoreGauge score={campaign.coordination_score} />
          </div>
        </div>

        {/* ---- Middle section: key stats row ---- */}
        <div className="mt-3 flex items-center gap-5 text-xs">
          {/* Accounts */}
          <span className="flex items-center gap-1.5 text-content-secondary">
            <svg
              className="h-3.5 w-3.5 text-content-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-1.06M18.75 6.75a3 3 0 11-6 0 3 3 0 016 0zm-2.25 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12 12.75a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            <span className="font-semibold font-mono tabular-nums text-content">
              {(campaign.account_count ?? 0).toLocaleString()}
            </span>
            <span className="text-content-muted">accounts</span>
          </span>

          {/* Edges */}
          <span className="flex items-center gap-1.5 text-content-secondary">
            <svg
              className="h-3.5 w-3.5 text-content-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
              />
            </svg>
            <span className="font-semibold font-mono tabular-nums text-content">
              {(campaign.edge_count ?? 0).toLocaleString()}
            </span>
            <span className="text-content-muted">edges</span>
          </span>

          {/* Platform dots */}
          <div className="flex items-center gap-1.5">
            {campaign.platforms.length > 0 ? (
              campaign.platforms.map((platform) => {
                const badge = getPlatformBadge(platform);
                return (
                  <span
                    key={platform}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badge.bg} ${badge.text}`}
                    title={platform}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                    {PLATFORM_ICONS[platform.toLowerCase()] ?? platform.slice(0, 2).toUpperCase()}
                  </span>
                );
              })
            ) : (
              <span className="text-content-muted text-[10px]">No platform</span>
            )}
          </div>

          {/* Last active */}
          <span
            className="ml-auto text-content-muted shrink-0"
            title={absoluteTime(campaign.last_activity_at)}
          >
            {relativeTime(campaign.last_activity_at)}
          </span>
        </div>

        {/* ---- Bottom section: coordination types + platform badges ---- */}
        {campaign.coordination_types.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {campaign.coordination_types.map((t) => (
              <span
                key={t}
                className="rounded-md bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-500/80 ring-1 ring-cyan-500/20"
              >
                {t.replace(/_/g, ' ')}
              </span>
            ))}
          </div>
        )}
      </button>

      {/* Bookmark toggle -- positioned top right, outside the main click area */}
      {onToggleBookmark && (
        <button
          aria-label={bookmarked ? `Unbookmark ${displayName}` : `Bookmark ${displayName}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(campaign.campaign_id);
          }}
          className="absolute right-3 top-3 shrink-0 rounded-md p-1.5 text-content-muted transition-colors hover:bg-gray-800 hover:text-amber-400"
        >
          {bookmarked ? (
            <svg className="h-4 w-4 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
            </svg>
          ) : (
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
              />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}
