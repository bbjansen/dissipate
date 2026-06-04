/* eslint-disable max-lines, max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { StatusBadge } from '@/shared/components/status-badge';
import { ConfidenceRadarChart } from './confidence-radar-chart';
import { PlatformDistributionChart } from './platform-distribution-chart';
import type { CampaignDto } from './campaign.types';
import {
  getThreatLevel,
  THREAT_COLORS,
  THREAT_TEXT_CLASSES,
  PLATFORM_ICONS,
  formatRelativeTime,
} from './campaign.types';

interface Props {
  campaign: CampaignDto;
}

export function CampaignSummaryPanel({ campaign }: Props) {
  const threatLevel = getThreatLevel(campaign.coordination_score);
  const scorePct = Math.round(campaign.coordination_score * 100);
  const threatColor = THREAT_COLORS[threatLevel];
  const scoreTextClass = THREAT_TEXT_CLASSES[threatLevel];

  const breakdown = [
    { key: 'structural', label: 'Structural', value: campaign.confidence_structural ?? 0 },
    { key: 'temporal', label: 'Temporal', value: campaign.confidence_temporal ?? 0 },
    { key: 'content', label: 'Content', value: campaign.confidence_content ?? 0 },
    { key: 'behavioral', label: 'Behavioral', value: campaign.confidence_behavioral ?? 0 },
  ];

  return (
    <section aria-label="Campaign summary" className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {campaign.detected_by && (
            <p className="mt-0.5 text-xs text-content-muted">
              Detected by <span className="text-content-secondary">{campaign.detected_by}</span>
            </p>
          )}
        </div>
        <StatusBadge status={campaign.status} />
      </div>

      {/* Coordination score gauge */}
      <div className="flex items-center justify-center">
        <div className="relative flex items-center justify-center">
          <svg width="140" height="90" viewBox="0 0 140 90" className="overflow-visible">
            {/* Background arc */}
            <path
              d={describeArc(70, 80, 55, 180, 360)}
              fill="none"
              stroke="#374151"
              strokeWidth="10"
              strokeLinecap="round"
            />
            {/* Score arc */}
            <path
              d={describeArc(70, 80, 55, 180, 180 + (scorePct / 100) * 180)}
              fill="none"
              stroke={threatColor}
              strokeWidth="10"
              strokeLinecap="round"
              style={{
                filter: `drop-shadow(0 0 6px ${threatColor}60)`,
              }}
            />
          </svg>
          {/* Center text */}
          <div className="absolute bottom-0 flex flex-col items-center">
            <span className={`text-3xl font-bold tabular-nums ${scoreTextClass}`}>{scorePct}</span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-content-muted">
              Coordination
            </span>
          </div>
        </div>
      </div>

      {/* Confidence breakdown */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium uppercase tracking-wider text-content-muted">
          Confidence breakdown
        </p>
        {(() => {
          const allZero = breakdown.every((d) => d.value === 0);
          return (
            <div className="grid grid-cols-[1fr_minmax(200px,_auto)] gap-4 items-start">
              <div className="space-y-2.5">
                {breakdown.map(({ key, label, value }) => {
                  const pct = Math.round(value * 100);
                  const barThreat = getThreatLevel(value);
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-content-secondary">{label}</span>
                        <span className={`font-mono font-medium ${THREAT_TEXT_CLASSES[barThreat]}`}>
                          {pct}%
                        </span>
                      </div>
                      <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-gray-800">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: THREAT_COLORS[barThreat],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="w-[220px]">
                {allZero ? (
                  <div className="flex h-[180px] items-center justify-center rounded-md border border-dashed border-border bg-gray-800/30">
                    <p className="text-xs text-content-muted">No confidence data yet</p>
                  </div>
                ) : (
                  <ConfidenceRadarChart
                    confidence={{
                      structural: campaign.confidence_structural,
                      temporal: campaign.confidence_temporal,
                      content: campaign.confidence_content,
                      behavioral: campaign.confidence_behavioral,
                    }}
                  />
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Stats grid with platform donut */}
      <div className="grid grid-cols-[1fr_auto] gap-3 items-start">
        <div className="grid grid-cols-2 gap-3">
          <StatCell
            label="Platforms"
            value={
              campaign.platforms.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {campaign.platforms.map((p) => (
                    <span
                      key={p}
                      className="inline-flex items-center rounded bg-gray-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent ring-1 ring-gray-700"
                      title={p}
                    >
                      {PLATFORM_ICONS[p.toLowerCase()] ?? p.slice(0, 2).toUpperCase()}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-content-muted">--</span>
              )
            }
          />
          <StatCell
            label="Accounts"
            value={
              <span className="text-xs font-bold font-mono tabular-nums text-content">
                {(campaign.account_count ?? 0).toLocaleString()}
              </span>
            }
          />
          <StatCell
            label="Edges"
            value={
              <span className="text-xs font-bold font-mono tabular-nums text-content">
                {(campaign.edge_count ?? 0).toLocaleString()}
              </span>
            }
          />
          <StatCell
            label="Observations"
            value={
              <span className="text-xs font-bold font-mono tabular-nums text-content">
                {(campaign.observation_count ?? 0).toLocaleString()}
              </span>
            }
          />
          <StatCell
            label="First activity"
            value={
              <span className="text-xs text-content" title={campaign.first_activity_at}>
                {formatRelativeTime(campaign.first_activity_at)}
              </span>
            }
          />
          <StatCell
            label="Last activity"
            value={
              <span className="text-xs text-content" title={campaign.last_activity_at}>
                {formatRelativeTime(campaign.last_activity_at)}
              </span>
            }
          />
        </div>
        {campaign.platforms.length > 0 && (
          <div className="flex flex-col items-center gap-1">
            <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
              Distribution
            </p>
            <PlatformDistributionChart platforms={campaign.platforms} />
          </div>
        )}
      </div>

      {/* Coordination types */}
      {campaign.coordination_types.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
            Coordination types
          </p>
          <div className="flex flex-wrap gap-1">
            {campaign.coordination_types.map((t) => (
              <span
                key={t}
                className="rounded-md bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-accent ring-1 ring-cyan-500/20"
              >
                {t.replace(/_/g, ' ')}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Narratives */}
      {(campaign.primary_narratives ?? []).length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
            Narratives
          </p>
          <div className="flex flex-wrap gap-1">
            {campaign.primary_narratives!.map((n, i) => (
              <span key={i} className="rounded-md bg-gray-800 px-2 py-0.5 text-xs text-content">
                {n}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Hashtags */}
      {(campaign.primary_hashtags ?? []).length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
            Hashtags
          </p>
          <div className="flex flex-wrap gap-1">
            {campaign.primary_hashtags!.map((h, i) => (
              <span
                key={i}
                className="rounded-md bg-blue-900/30 px-2 py-0.5 text-xs font-medium text-blue-300 ring-1 ring-blue-800/40"
              >
                #{h}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Target entities */}
      {(campaign.target_entities ?? []).length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
            Target entities
          </p>
          <div className="flex flex-wrap gap-1">
            {campaign.target_entities!.map((e, i) => (
              <span
                key={i}
                className="rounded-md bg-red-900/20 px-2 py-0.5 text-xs font-medium text-red-300 ring-1 ring-red-800/30"
              >
                {e}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** Stat cell for the grid layout */
function StatCell({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md bg-white/[0.02] px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted">{label}</p>
      <div className="mt-1">{value}</div>
    </div>
  );
}

/**
 * Compute SVG arc path for the gauge visualization.
 * Angles in degrees; 0 = 3 o'clock, 180 = 9 o'clock (semicircle top).
 */
function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const clampedEnd = Math.min(endAngle, startAngle + 179.99);
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = clampedEnd - startAngle > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}
