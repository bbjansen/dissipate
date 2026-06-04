'use client';

import { useState } from 'react';
import { useRadarWatchlists, useRadarTrends } from '../hooks/use-radar-rpc';

function formatHour(ts: string): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function RadarTrendChartPanel() {
  const { data: watchlists, isLoading: wlLoading } = useRadarWatchlists();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hours, setHours] = useState(24);

  // Auto-select first enabled item if none selected
  const activeItems = watchlists?.filter((w) => w.enabled) ?? [];
  const effectiveId = selectedId ?? activeItems[0]?.id ?? null;

  const { data: trends, isLoading: trendLoading } = useRadarTrends(effectiveId, hours);

  if (wlLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (!activeItems.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg
          className="h-8 w-8 text-[var(--text-muted)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No active watchlist items</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Add and enable watchlist items to see trend data
        </p>
      </div>
    );
  }

  const dataPoints = trends ?? [];
  const maxVolume = Math.max(...dataPoints.map((d) => d.volume), 1);

  return (
    <div className="h-full flex flex-col p-3 gap-3">
      {/* Controls */}
      <div className="flex items-center gap-2">
        <select
          value={effectiveId ?? ''}
          onChange={(e) => setSelectedId(e.target.value || null)}
          className="flex-1 rounded-md border border-[var(--border-primary)] bg-[var(--bg-card)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500/50"
        >
          {activeItems.map((item) => (
            <option key={item.id} value={item.id}>
              {item.item_value} {item.label ? `(${item.label})` : ''}
            </option>
          ))}
        </select>

        <div className="flex rounded-md border border-[var(--border-primary)] overflow-hidden">
          {[6, 12, 24, 48].map((h) => (
            <button
              key={h}
              onClick={() => setHours(h)}
              className={`px-2 py-1 text-[10px] font-semibold transition-colors ${
                hours === h
                  ? 'bg-blue-500 text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {h}h
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      {trendLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
        </div>
      ) : dataPoints.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <p className="text-xs text-[var(--text-muted)]">No data for this time range</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-1">
          {/* Volume bars */}
          <div className="flex-1 flex items-end gap-px">
            {dataPoints.map((point, i) => {
              const heightPct = Math.max((point.volume / maxVolume) * 100, 2);
              const sentimentColor =
                point.sentiment != null
                  ? point.sentiment > 0.2
                    ? 'bg-emerald-400'
                    : point.sentiment < -0.2
                      ? 'bg-red-400'
                      : 'bg-blue-400'
                  : 'bg-blue-400';

              return (
                <div
                  key={i}
                  className="flex-1 flex flex-col items-center justify-end group relative"
                >
                  {/* Tooltip */}
                  <div className="absolute bottom-full mb-1 hidden group-hover:block bg-[var(--bg-card)] border border-[var(--border-primary)] rounded px-2 py-1 text-[9px] text-[var(--text-primary)] whitespace-nowrap z-10 shadow-lg">
                    <p>{formatHour(point.timestamp)}</p>
                    <p>Vol: {point.volume}</p>
                    {point.sentiment != null && <p>Sent: {point.sentiment.toFixed(2)}</p>}
                  </div>

                  <div
                    className={`w-full rounded-t ${sentimentColor} opacity-80 hover:opacity-100 transition-all`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* X-axis labels */}
          <div className="flex justify-between">
            {dataPoints.length > 0 && (
              <>
                <span className="text-[9px] text-[var(--text-muted)]">
                  {formatHour(dataPoints[0]!.timestamp)}
                </span>
                <span className="text-[9px] text-[var(--text-muted)]">
                  {formatHour(dataPoints[dataPoints.length - 1]!.timestamp)}
                </span>
              </>
            )}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-center gap-4 pt-1">
            <div className="flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-[9px] text-[var(--text-muted)]">Positive</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-blue-400" />
              <span className="text-[9px] text-[var(--text-muted)]">Neutral</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-red-400" />
              <span className="text-[9px] text-[var(--text-muted)]">Negative</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
