'use client';

import { ConfidenceCompareBar } from './campaign-compare-atoms';
import { ConfidenceRadarChart } from './confidence-radar-chart';
import type { CampaignDto } from './campaign.types';

interface CampaignCompareConfidenceProps {
  campA: CampaignDto;
  campB: CampaignDto;
  nameA: string;
  nameB: string;
}

export function CampaignCompareConfidence({
  campA,
  campB,
  nameA,
  nameB,
}: CampaignCompareConfidenceProps) {
  return (
    <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
          Confidence Breakdown
        </h3>
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cyan-500" />
            <span className="text-content-secondary">{nameA}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-purple-500" />
            <span className="text-content-secondary">{nameB}</span>
          </span>
        </div>
      </div>

      <ConfidenceCompareBar
        label="Structural"
        valueA={campA.confidence_structural ?? 0}
        valueB={campB.confidence_structural ?? 0}
        nameA={nameA}
        nameB={nameB}
      />
      <ConfidenceCompareBar
        label="Temporal"
        valueA={campA.confidence_temporal ?? 0}
        valueB={campB.confidence_temporal ?? 0}
        nameA={nameA}
        nameB={nameB}
      />
      <ConfidenceCompareBar
        label="Content"
        valueA={campA.confidence_content ?? 0}
        valueB={campB.confidence_content ?? 0}
        nameA={nameA}
        nameB={nameB}
      />
      <ConfidenceCompareBar
        label="Behavioral"
        valueA={campA.confidence_behavioral ?? 0}
        valueB={campB.confidence_behavioral ?? 0}
        nameA={nameA}
        nameB={nameB}
      />

      <div className="grid grid-cols-2 gap-4 pt-2">
        <div>
          <p className="mb-1 text-center text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameA}
          </p>
          <ConfidenceRadarChart
            confidence={{
              structural: campA.confidence_structural,
              temporal: campA.confidence_temporal,
              content: campA.confidence_content,
              behavioral: campA.confidence_behavioral,
            }}
          />
        </div>
        <div>
          <p className="mb-1 text-center text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameB}
          </p>
          <ConfidenceRadarChart
            confidence={{
              structural: campB.confidence_structural,
              temporal: campB.confidence_temporal,
              content: campB.confidence_content,
              behavioral: campB.confidence_behavioral,
            }}
          />
        </div>
      </div>
    </div>
  );
}
