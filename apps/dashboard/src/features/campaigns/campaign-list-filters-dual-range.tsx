'use client';

import { useRef } from 'react';

interface DualRangeSliderProps {
  min: number;
  max: number;
  step: number;
  valueMin: number;
  valueMax: number;
  onChange: (low: number, high: number) => void;
  accentColor: string;
}

export function DualRangeSlider({
  min,
  max,
  step,
  valueMin,
  valueMax,
  onChange,
  accentColor,
}: DualRangeSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  const lowPct = ((valueMin - min) / (max - min)) * 100;
  const highPct = ((valueMax - min) / (max - min)) * 100;

  return (
    <div className="relative h-6 w-full select-none" ref={trackRef}>
      <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-gray-800" />
      <div
        className={`absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full ${accentColor}`}
        style={{ left: `${lowPct}%`, width: `${highPct - lowPct}%` }}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={valueMin}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v <= valueMax) onChange(v, valueMax);
        }}
        className="pointer-events-none absolute top-0 z-20 h-6 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_6px_rgba(6,182,212,0.5)] [&::-webkit-slider-thumb]:cursor-pointer"
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={valueMax}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v >= valueMin) onChange(valueMin, v);
        }}
        className="pointer-events-none absolute top-0 z-30 h-6 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_6px_rgba(6,182,212,0.5)] [&::-webkit-slider-thumb]:cursor-pointer"
      />
    </div>
  );
}
