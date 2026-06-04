/* eslint-disable max-lines, max-params, react-hooks/purity, react-hooks/refs -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CampaignListItemDto, CampaignState } from './campaign.types';
import { PLATFORM_ICONS } from './campaign.types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BubbleData {
  campaign: CampaignListItemDto;
  x: number;
  y: number;
  r: number;
  color: string;
  opacity: number;
  glowIntensity: number;
  animDelay: number;
  floatOffsetX: number;
  floatOffsetY: number;
  floatDuration: number;
}

interface TooltipData {
  campaign: CampaignListItemDto;
  x: number;
  y: number;
}

// ---------------------------------------------------------------------------
// Color / sizing helpers
// ---------------------------------------------------------------------------

function getBubbleColor(score: number): string {
  if (score > 0.7) return '#ef4444'; // red
  if (score > 0.5) return '#f59e0b'; // amber
  if (score > 0.3) return '#06b6d4'; // cyan
  return '#6b7280'; // gray
}

function getBubbleOpacity(campaign: CampaignListItemDto): number {
  const scores = [
    campaign.confidence_structural,
    campaign.confidence_temporal,
    campaign.confidence_content,
    campaign.confidence_behavioral,
  ].filter((v): v is number => v != null && v > 0);

  if (scores.length === 0) return 0.6;
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return 0.45 + avg * 0.55;
}

function getGlowIntensity(score: number): number {
  if (score > 0.7) return 0.6;
  if (score > 0.5) return 0.3;
  return 0;
}

const STATUS_DOT_COLOR: Record<CampaignState, string> = {
  detected: '#22c55e',
  candidate: '#eab308',
  confirmed: '#ef4444',
  under_review: '#f97316',
  disputed: '#a855f7',
  retracted: '#6b7280',
  archived: '#4b5563',
  superseded: '#64748b',
};

function scaleRadius(observationCount: number | null, minObs: number, maxObs: number): number {
  const MIN_R = 20;
  const MAX_R = 80;
  const count = observationCount ?? 0;
  if (maxObs <= minObs) return (MIN_R + MAX_R) / 2;
  const t = Math.sqrt((count - minObs) / (maxObs - minObs));
  return MIN_R + t * (MAX_R - MIN_R);
}

// ---------------------------------------------------------------------------
// Circle packing — greedy placement with collision avoidance
// ---------------------------------------------------------------------------

interface PlacedCircle {
  x: number;
  y: number;
  r: number;
}

function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
  padding: number
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return dist < ar + br + padding;
}

function packCircles(radii: number[], width: number, height: number): PlacedCircle[] {
  const placed: PlacedCircle[] = [];
  const padding = 6;
  const centerX = width / 2;
  const centerY = height / 2;

  for (let i = 0; i < radii.length; i++) {
    const r = radii[i];
    let bestX = centerX;
    let bestY = centerY;
    let found = false;

    // Spiral outward from center to find a non-overlapping position
    const maxAttempts = 600;
    const angleStep = 0.3;
    const radiusStep = 2;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const angle = attempt * angleStep;
      const spiralR = attempt * radiusStep;
      const cx = centerX + spiralR * Math.cos(angle);
      const cy = centerY + spiralR * Math.sin(angle);

      // Check bounds
      if (cx - r < padding || cx + r > width - padding) continue;
      if (cy - r < padding || cy + r > height - padding) continue;

      // Check collisions with placed circles
      let collides = false;
      for (const p of placed) {
        if (circlesOverlap(cx, cy, r, p.x, p.y, p.r, padding)) {
          collides = true;
          break;
        }
      }

      if (!collides) {
        bestX = cx;
        bestY = cy;
        found = true;
        break;
      }
    }

    if (!found) {
      // Fallback: place at spiral position even if slightly off, clamped to bounds
      const angle = i * 2.39996;
      const spiralR = 50 + i * 15;
      bestX = Math.max(
        r + padding,
        Math.min(width - r - padding, centerX + spiralR * Math.cos(angle))
      );
      bestY = Math.max(
        r + padding,
        Math.min(height - r - padding, centerY + spiralR * Math.sin(angle))
      );
    }

    placed.push({ x: bestX, y: bestY, r });
  }

  return placed;
}

// ---------------------------------------------------------------------------
// Truncate label to fit inside bubble
// ---------------------------------------------------------------------------

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1) + '\u2026';
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface CampaignBubbleViewProps {
  campaigns: CampaignListItemDto[];
}

export function CampaignBubbleView({ campaigns }: CampaignBubbleViewProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 900, height: 500 });
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const [entered, setEntered] = useState(false);

  // Measure container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setDimensions({
          width: entry.contentRect.width,
          height: Math.max(entry.contentRect.height, 400),
        });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Entrance animation trigger
  useEffect(() => {
    const timer = setTimeout(() => setEntered(true), 50);
    return () => clearTimeout(timer);
  }, []);

  // Build bubble data
  const bubbles = useMemo<BubbleData[]>(() => {
    if (campaigns.length === 0) return [];

    const observations = campaigns.map((c) => c.observation_count ?? 0);
    const minObs = Math.min(...observations);
    const maxObs = Math.max(...observations);

    // Sort descending by observation count for packing (largest first)
    const sorted = [...campaigns].sort(
      (a, b) => (b.observation_count ?? 0) - (a.observation_count ?? 0)
    );

    const radii = sorted.map((c) => scaleRadius(c.observation_count, minObs, maxObs));

    const placed = packCircles(radii, dimensions.width, dimensions.height);

    return sorted.map((campaign, i) => ({
      campaign,
      x: placed[i].x,
      y: placed[i].y,
      r: placed[i].r,
      color: getBubbleColor(campaign.coordination_score),
      opacity: getBubbleOpacity(campaign),
      glowIntensity: getGlowIntensity(campaign.coordination_score),
      animDelay: i * 60,
      floatOffsetX: (Math.random() - 0.5) * 6,
      floatOffsetY: (Math.random() - 0.5) * 6,
      floatDuration: 4 + Math.random() * 3,
    }));
  }, [campaigns, dimensions]);

  const handleBubbleClick = useCallback(
    (campaignId: string) => {
      router.push(`/campaigns/${campaignId}`);
    },
    [router]
  );

  const handleMouseEnter = useCallback(
    (campaign: CampaignListItemDto, svgX: number, svgY: number) => {
      setTooltip({ campaign, x: svgX, y: svgY });
    },
    []
  );

  const handleMouseLeave = useCallback(() => {
    setTooltip(null);
  }, []);

  if (campaigns.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-8 py-16 text-center">
        <div className="mb-4 rounded-full bg-gray-800/50 p-5">
          <svg
            className="h-10 w-10 text-content-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
            />
          </svg>
        </div>
        <p className="text-lg font-medium text-content">No campaigns detected</p>
        <p className="mt-2 max-w-sm text-xs text-content-muted">
          The detection engine is actively monitoring for coordinated inauthentic behavior.
          Campaigns will appear here when patterns are identified.
        </p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-[500px] w-full">
      {/* CSS keyframes for float animation */}
      <style>{`
        @keyframes bubble-float {
          0%, 100% { transform: translate(0, 0); }
          25% { transform: translate(var(--float-x), calc(var(--float-y) * -1)); }
          50% { transform: translate(calc(var(--float-x) * -0.5), var(--float-y)); }
          75% { transform: translate(calc(var(--float-x) * -1), calc(var(--float-y) * 0.5)); }
        }
        @keyframes bubble-scale-in {
          from { transform: scale(0); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
      `}</style>

      <svg
        width={dimensions.width}
        height={dimensions.height}
        viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
        className="overflow-visible"
      >
        <defs>
          {/* Glow filters for high-score campaigns */}
          {bubbles
            .filter((b) => b.glowIntensity > 0)
            .map((b) => (
              <filter
                key={`glow-${b.campaign.campaign_id}`}
                id={`glow-${b.campaign.campaign_id}`}
                x="-50%"
                y="-50%"
                width="200%"
                height="200%"
              >
                <feGaussianBlur
                  in="SourceGraphic"
                  stdDeviation={4 + b.glowIntensity * 6}
                  result="blur"
                />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            ))}
        </defs>

        {bubbles.map((b) => {
          const label = b.campaign.name ?? b.campaign.slug;
          const maxChars = Math.max(4, Math.floor(b.r / 5));
          const truncated = truncateLabel(label, maxChars);
          const fontSize = Math.max(8, Math.min(12, b.r / 5));
          const statusColor = STATUS_DOT_COLOR[b.campaign.status] ?? '#6b7280';

          return (
            <g
              key={b.campaign.campaign_id}
              style={
                {
                  '--float-x': `${b.floatOffsetX}px`,
                  '--float-y': `${b.floatOffsetY}px`,
                  animation: entered
                    ? `bubble-float ${b.floatDuration}s ease-in-out infinite`
                    : 'none',
                  transformOrigin: `${b.x}px ${b.y}px`,
                } as React.CSSProperties
              }
            >
              {/* Scale-in wrapper */}
              <g
                style={{
                  transformOrigin: `${b.x}px ${b.y}px`,
                  animation: `bubble-scale-in 0.5s ease-out ${b.animDelay}ms both`,
                }}
              >
                {/* Glow ring for high-score */}
                {b.glowIntensity > 0 && (
                  <circle
                    cx={b.x}
                    cy={b.y}
                    r={b.r + 3}
                    fill="none"
                    stroke={b.color}
                    strokeWidth={1.5}
                    opacity={b.glowIntensity * 0.5}
                    filter={`url(#glow-${b.campaign.campaign_id})`}
                  />
                )}

                {/* Main bubble */}
                <circle
                  cx={b.x}
                  cy={b.y}
                  r={b.r}
                  fill={b.color}
                  opacity={b.opacity * 0.2}
                  stroke={b.color}
                  strokeWidth={1.5}
                  strokeOpacity={b.opacity * 0.7}
                  className="cursor-pointer transition-all duration-200 hover:brightness-125"
                  onClick={() => handleBubbleClick(b.campaign.campaign_id)}
                  onMouseEnter={(e) => {
                    const svg = e.currentTarget.ownerSVGElement;
                    if (!svg) return;
                    const pt = svg.createSVGPoint();
                    pt.x = e.clientX;
                    pt.y = e.clientY;
                    const svgPt = pt.matrixTransform(svg.getScreenCTM()?.inverse());
                    handleMouseEnter(b.campaign, svgPt.x, svgPt.y);
                  }}
                  onMouseLeave={handleMouseLeave}
                />

                {/* Inner fill gradient effect */}
                <circle
                  cx={b.x}
                  cy={b.y - b.r * 0.15}
                  r={b.r * 0.6}
                  fill={b.color}
                  opacity={b.opacity * 0.08}
                  className="pointer-events-none"
                />

                {/* Status dot */}
                <circle
                  cx={b.x + b.r * 0.6}
                  cy={b.y - b.r * 0.6}
                  r={Math.max(3, b.r * 0.1)}
                  fill={statusColor}
                  stroke="#111827"
                  strokeWidth={1.5}
                  className="pointer-events-none"
                />

                {/* Label */}
                <text
                  x={b.x}
                  y={b.r > 30 ? b.y : b.y + b.r + 14}
                  textAnchor="middle"
                  dominantBaseline={b.r > 30 ? 'central' : 'auto'}
                  fill="#e5e7eb"
                  fontSize={fontSize}
                  fontWeight={500}
                  className="pointer-events-none select-none"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
                >
                  {truncated}
                </text>

                {/* Score under label for larger bubbles */}
                {b.r > 40 && (
                  <text
                    x={b.x}
                    y={b.y + fontSize * 0.8}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={b.color}
                    fontSize={Math.max(8, fontSize - 2)}
                    fontWeight={600}
                    opacity={0.9}
                    className="pointer-events-none select-none"
                  >
                    {Math.round(b.campaign.coordination_score * 100)}%
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <BubbleTooltip
          campaign={tooltip.campaign}
          containerRef={containerRef}
          svgX={tooltip.x}
          svgY={tooltip.y}
          svgWidth={dimensions.width}
          svgHeight={dimensions.height}
        />
      )}

      {/* Legend */}
      <div className="absolute bottom-3 left-3 flex items-center gap-4 rounded-lg bg-surface-card px-3 py-2 text-[10px] text-content-secondary backdrop-blur-sm">
        <span className="font-medium text-content">Score:</span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-gray-500" />
          &lt;0.3
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
          0.3-0.5
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          0.5-0.7
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
          &gt;0.7
        </span>
        <span className="ml-2 h-3 w-px bg-gray-700" />
        <span className="font-medium text-content">Size:</span>
        <span>observations</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tooltip
// ---------------------------------------------------------------------------

function BubbleTooltip({
  campaign,
  containerRef,
  svgX,
  svgY,
  svgWidth,
  svgHeight,
}: {
  campaign: CampaignListItemDto;
  containerRef: React.RefObject<HTMLDivElement | null>;
  svgX: number;
  svgY: number;
  svgWidth: number;
  svgHeight: number;
}) {
  const containerRect = containerRef.current?.getBoundingClientRect();
  if (!containerRect) return null;

  // Position tooltip relative to the container
  const tooltipWidth = 260;
  const tooltipHeight = 170;
  let left = svgX + 16;
  let top = svgY - tooltipHeight / 2;

  // Flip if near right edge
  if (left + tooltipWidth > svgWidth - 10) {
    left = svgX - tooltipWidth - 16;
  }
  // Clamp vertical
  if (top < 10) top = 10;
  if (top + tooltipHeight > svgHeight - 10) top = svgHeight - tooltipHeight - 10;

  const statusColor = STATUS_DOT_COLOR[campaign.status] ?? '#6b7280';
  const scoreColor = getBubbleColor(campaign.coordination_score);
  const label = campaign.name ?? campaign.slug;

  return (
    <div
      className="pointer-events-none absolute z-50 rounded-lg border border-border bg-gray-800 px-3 py-2.5 text-xs shadow-xl"
      style={{ left, top, width: tooltipWidth }}
    >
      <div className="mb-2 flex items-start gap-2">
        <span
          className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: statusColor }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-content">{label}</p>
          <p className="text-[10px] text-content-secondary">{campaign.slug}</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-content-secondary">Coordination</span>
          <span className="font-mono font-bold" style={{ color: scoreColor }}>
            {(campaign.coordination_score * 100).toFixed(0)}%
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-content-secondary">Observations</span>
          <span className="font-mono text-content">
            {(campaign.observation_count ?? 0).toLocaleString()}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-content-secondary">Accounts</span>
          <span className="font-mono text-content">{campaign.account_count.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-content-secondary">Platforms</span>
          <div className="flex gap-1">
            {campaign.platforms.map((p) => (
              <span
                key={p}
                className="rounded bg-gray-700 px-1.5 py-0.5 text-[9px] font-medium text-content"
              >
                {PLATFORM_ICONS[p.toLowerCase()] ?? p}
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-content-secondary">Status</span>
          <span className="flex items-center gap-1.5 capitalize text-content">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
            {campaign.status.replace('_', ' ')}
          </span>
        </div>
      </div>
    </div>
  );
}
