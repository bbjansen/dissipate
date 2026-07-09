'use client';

import { DualRangeSlider } from './campaign-list-filters-dual-range';

interface ConfidenceRangeFilterGroupProps {
  confidenceMin: number;
  confidenceMax: number;
  onChange: (low: number, high: number) => void;
}

export function ConfidenceRangeFilterGroup({
  confidenceMin,
  confidenceMax,
  onChange,
}: ConfidenceRangeFilterGroupProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wider text-content-muted">
          Detection Confidence Range
        </p>
        <span className="font-mono text-xs text-accent">
          {Math.round(confidenceMin * 100)}% &ndash; {Math.round(confidenceMax * 100)}%
        </span>
      </div>
      <div className="max-w-md">
        <DualRangeSlider
          min={0}
          max={1}
          step={0.05}
          valueMin={confidenceMin}
          valueMax={confidenceMax}
          onChange={onChange}
          accentColor="bg-violet-500"
        />
        <div className="mt-1 flex justify-between text-[10px] text-content-muted">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
}
