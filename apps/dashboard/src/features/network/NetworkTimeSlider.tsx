/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface TimeWindow {
  from: Date;
  to: Date;
}

interface Props {
  /** Earliest edge timestamp in the current dataset */
  earliestTimestamp: Date;
  /** Latest edge timestamp (defaults to now) */
  latestTimestamp?: Date;
  /** Called when the user drags the slider or playback advances */
  onTimeWindowChange: (window: TimeWindow) => void;
  /** Whether data is currently loading */
  isLoading?: boolean;
}

const PLAYBACK_SPEEDS = [1, 2, 5] as const;
type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

/** Base interval between playback ticks in ms */
const BASE_TICK_MS = 200;

function formatDateShort(d: Date): string {
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ${min % 60}m`;
  const days = Math.floor(hr / 24);
  return `${days}d ${hr % 24}h`;
}

export function NetworkTimeSlider({
  earliestTimestamp,
  latestTimestamp,
  onTimeWindowChange,
  isLoading,
}: Props) {
  const maxTime = latestTimestamp ?? new Date();
  const minTime = earliestTimestamp;
  const totalRangeMs = maxTime.getTime() - minTime.getTime();

  // Slider value: 0 = show from earliest to earliest, 1000 = show full range
  const [sliderValue, setSliderValue] = useState(1000);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const playbackRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Window width in slider units (how many slider units the visible window covers)
  // The "to" cursor is controlled by sliderValue; the window always starts at minTime
  // This means the slider sweeps the "to" edge from min to max
  const currentTo = new Date(minTime.getTime() + (sliderValue / 1000) * totalRangeMs);

  const emitChange = useCallback(
    (value: number) => {
      const to = new Date(minTime.getTime() + (value / 1000) * totalRangeMs);
      onTimeWindowChange({ from: minTime, to });
    },
    [minTime, totalRangeMs, onTimeWindowChange]
  );

  // Handle slider drag
  const handleSliderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = Number(e.target.value);
      setSliderValue(val);
      emitChange(val);
    },
    [emitChange]
  );

  // Playback logic
  useEffect(() => {
    if (!isPlaying) {
      if (playbackRef.current) {
        clearInterval(playbackRef.current);
        playbackRef.current = null;
      }
      return;
    }

    const stepSize = Math.max(1, Math.round(speed * 2));
    const interval = BASE_TICK_MS / speed;

    playbackRef.current = setInterval(() => {
      setSliderValue((prev) => {
        const next = Math.min(prev + stepSize, 1000);
        if (next >= 1000) {
          setIsPlaying(false);
        }
        return next;
      });
    }, interval);

    return () => {
      if (playbackRef.current) {
        clearInterval(playbackRef.current);
        playbackRef.current = null;
      }
    };
  }, [isPlaying, speed]);

  // Emit changes during playback
  useEffect(() => {
    if (isPlaying) {
      emitChange(sliderValue);
    }
  }, [sliderValue, isPlaying, emitChange]);

  const handlePlay = useCallback(() => {
    if (sliderValue >= 1000) {
      // Reset to beginning before playing
      setSliderValue(0);
      emitChange(0);
    }
    setIsPlaying(true);
  }, [sliderValue, emitChange]);

  const handlePause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const handleSpeedCycle = useCallback(() => {
    setSpeed((prev) => {
      const idx = PLAYBACK_SPEEDS.indexOf(prev);
      return PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    });
  }, []);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setSliderValue(1000);
    emitChange(1000);
  }, [emitChange]);

  const progress = (sliderValue / 1000) * 100;

  if (totalRangeMs <= 0) return null;

  return (
    <div className="border-t border-border/50 bg-surface/80 px-4 py-3">
      <div className="flex items-center gap-3">
        {/* Play/Pause button */}
        <button
          type="button"
          onClick={isPlaying ? handlePause : handlePlay}
          disabled={isLoading}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-cyan-600/80 text-white transition-colors hover:bg-cyan-500/80 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
        >
          {isPlaying ? (
            <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
              <rect x="1" y="1" width="3" height="12" rx="1" />
              <rect x="8" y="1" width="3" height="12" rx="1" />
            </svg>
          ) : (
            <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
              <path d="M1 1.5v11l10-5.5z" />
            </svg>
          )}
        </button>

        {/* Speed control */}
        <button
          type="button"
          onClick={handleSpeedCycle}
          className="shrink-0 rounded bg-gray-800/60 px-2 py-1 text-[11px] font-semibold tabular-nums text-content-secondary transition-colors hover:bg-gray-700/60 hover:text-content"
          aria-label={`Playback speed: ${speed}x`}
        >
          {speed}x
        </button>

        {/* From timestamp */}
        <span className="shrink-0 text-[11px] tabular-nums text-content-muted">
          {formatDateShort(minTime)}
        </span>

        {/* Slider track */}
        <div className="relative flex-1">
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-gray-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-600/80 to-cyan-400/60 transition-[width] duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={1000}
            step={1}
            value={sliderValue}
            onChange={handleSliderChange}
            className="absolute inset-0 h-2 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-lg [&::-webkit-slider-thumb]:shadow-cyan-500/30 [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-125"
          />
        </div>

        {/* To timestamp (current position) */}
        <span className="shrink-0 text-[11px] tabular-nums text-cyan-400">
          {formatDateShort(currentTo)}
        </span>

        {/* Reset button */}
        <button
          type="button"
          onClick={handleReset}
          className="shrink-0 rounded p-1.5 text-content-muted transition-colors hover:bg-white/[0.04] hover:text-content"
          aria-label="Reset to full range"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 12a9 9 0 1 1 3 6.76" />
            <polyline points="3 22 3 16 9 16" />
          </svg>
        </button>

        {/* Duration label */}
        <span className="shrink-0 rounded bg-gray-800/60 px-2 py-0.5 text-[10px] tabular-nums text-content-muted">
          {formatDuration(currentTo.getTime() - minTime.getTime())} window
        </span>
      </div>
    </div>
  );
}
