/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import type { TooltipState, EdgeTooltipState } from './types';
import { platformBadgeColor, scoreThreatLevel } from './types';

function ScoreBar({ label, value, barColor }: { label: string; value: number; barColor: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 text-[10px] text-content-muted">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-700/60">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
      <span className="w-8 text-right text-[11px] tabular-nums text-content">
        {value.toFixed(2)}
      </span>
    </div>
  );
}

interface NodeTooltipProps {
  tooltip: TooltipState;
}

export function NodeTooltip({ tooltip }: NodeTooltipProps) {
  if (!tooltip.visible) return null;

  const automationThreat = scoreThreatLevel(tooltip.automationScore);
  const coordinationThreat = scoreThreatLevel(tooltip.coordinationScore);

  return (
    <div
      className="pointer-events-none absolute z-50"
      style={{
        left: tooltip.x,
        top: tooltip.y,
        transform: 'translate(-50%, -100%)',
      }}
    >
      <div className="w-56 rounded-lg border border-border/40 bg-gray-800 p-3 shadow-2xl shadow-black/40">
        {/* Header with platform badge */}
        <div className="mb-2.5 flex items-center gap-2">
          <span
            className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
            style={{ backgroundColor: platformBadgeColor(tooltip.platform) }}
          >
            {tooltip.platform}
          </span>
          <span className="truncate text-xs font-medium text-content">{tooltip.label}</span>
        </div>

        {/* Score bars */}
        <div className="mb-2 space-y-1.5">
          <ScoreBar
            label="Automation"
            value={tooltip.automationScore}
            barColor={
              tooltip.automationScore > 0.6
                ? '#ef4444'
                : tooltip.automationScore > 0.3
                  ? '#eab308'
                  : '#22c55e'
            }
          />
          <ScoreBar
            label="Coordination"
            value={tooltip.coordinationScore}
            barColor={
              tooltip.coordinationScore > 0.6
                ? '#ef4444'
                : tooltip.coordinationScore > 0.3
                  ? '#eab308'
                  : '#22c55e'
            }
          />
        </div>

        {/* Metadata row */}
        <div className="flex items-center justify-between border-t border-border/30 pt-2">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <span className="text-[10px] text-content-muted">Observations</span>
              <span className="text-xs font-semibold tabular-nums text-content">
                {tooltip.observationCount.toLocaleString()}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-content-muted">Threat</span>
              <span
                className={`text-xs font-semibold ${
                  tooltip.automationScore > tooltip.coordinationScore
                    ? automationThreat.color
                    : coordinationThreat.color
                }`}
              >
                {tooltip.automationScore > tooltip.coordinationScore
                  ? automationThreat.label
                  : coordinationThreat.label}
              </span>
            </div>
          </div>
        </div>

        {/* Click hint */}
        <div className="mt-2 border-t border-border/20 pt-1.5 text-center text-[10px] text-content-muted">
          Click to view account
        </div>
      </div>
    </div>
  );
}

interface EdgeTooltipProps {
  edgeTooltip: EdgeTooltipState;
}

export function EdgeTooltipOverlay({ edgeTooltip }: EdgeTooltipProps) {
  if (!edgeTooltip.visible) return null;

  return (
    <div
      className="pointer-events-none absolute z-50"
      style={{
        left: edgeTooltip.x,
        top: edgeTooltip.y,
        transform: 'translate(-50%, -100%)',
      }}
    >
      <div className="w-52 rounded-lg border border-border/40 bg-gray-800 p-3 shadow-2xl shadow-black/40">
        {/* Edge type badge */}
        <div className="mb-2 flex items-center gap-2">
          <span
            className="inline-flex h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: edgeTooltip.color }}
          />
          <span className="text-xs font-medium text-content">{edgeTooltip.edgeType}</span>
        </div>

        {/* Source -> Target */}
        <div className="mb-2 flex items-center gap-1.5 text-[11px]">
          <span className="truncate font-mono text-accent">{edgeTooltip.sourceLabel}</span>
          <svg width="12" height="8" viewBox="0 0 12 8" className="shrink-0 text-content-muted">
            <path
              d="M0 4h9M7 1l3 3-3 3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="truncate font-mono text-accent">{edgeTooltip.targetLabel}</span>
        </div>

        {/* Weight */}
        <div className="flex items-center justify-between border-t border-border/30 pt-2">
          <span className="text-[10px] text-content-muted">Weight</span>
          <span className="text-xs font-semibold tabular-nums text-amber-400">
            {edgeTooltip.weight.toFixed(3)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface FlowGlowOverlayProps {
  animateFlows?: boolean;
}

export function FlowGlowOverlay({ animateFlows }: FlowGlowOverlayProps) {
  if (!animateFlows) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 mix-blend-screen opacity-20"
      style={{
        background: 'radial-gradient(ellipse at center, rgba(6,182,212,0.15) 0%, transparent 70%)',
        filter: 'blur(40px)',
      }}
    />
  );
}

interface SelectionBadgeProps {
  selectedNodes?: Set<string> | null;
}

export function SelectionBadge({ selectedNodes }: SelectionBadgeProps) {
  if (!selectedNodes || selectedNodes.size === 0) return null;

  return (
    <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2">
      <div className="flex items-center gap-2 rounded-full border border-cyan-500/30 bg-surface-card px-3 py-1.5 shadow-lg backdrop-blur-sm">
        <span className="inline-flex h-2 w-2 rounded-full bg-cyan-400" />
        <span className="text-xs font-medium text-cyan-300">
          {selectedNodes.size} node{selectedNodes.size !== 1 ? 's' : ''} selected
        </span>
      </div>
    </div>
  );
}

interface BoxSelectOverlayProps {
  boxRect: { x: number; y: number; w: number; h: number } | null;
}

export function BoxSelectOverlay({ boxRect }: BoxSelectOverlayProps) {
  if (!boxRect) return null;

  return (
    <div
      className="pointer-events-none absolute border border-cyan-400/60 bg-cyan-400/10"
      style={{
        left: boxRect.x,
        top: boxRect.y,
        width: boxRect.w,
        height: boxRect.h,
      }}
    />
  );
}
