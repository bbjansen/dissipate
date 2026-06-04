'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSocketEvent, useSocket } from '@/shared/hooks/use-socket.hook';
import { useAuthStore } from '@/shared/stores/auth.store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const POLL_INTERVAL_MS = 10_000;

export function ActivityPulse() {
  const { status } = useSocket();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [rate, setRate] = useState(0);
  const [pulse, setPulse] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const historyRef = useRef<{ time: number; count: number }[]>([]);

  // Poll observation count and compute rolling rate. /v1/stats/overview is
  // community-auth gated to avoid leaking operational telemetry to anonymous
  // visitors, so don't fire the request until the user has a session.
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;

    async function poll() {
      try {
        const res = await fetch(`${API_BASE}/v1/stats/overview`, { credentials: 'include' });
        if (!res.ok) return;
        const data = await res.json();
        const count = data.observations ?? data.total_observations ?? data.totalObservations ?? 0;
        if (!active) return;

        setTotal(count);

        const now = Date.now();
        historyRef.current.push({ time: now, count });

        // Keep last 3 minutes of history
        const cutoff = now - 180_000;
        historyRef.current = historyRef.current.filter((h) => h.time > cutoff);

        // Compute rate from oldest to newest sample
        const history = historyRef.current;
        if (history.length >= 2) {
          const oldest = history[0];
          const newest = history[history.length - 1];
          const timeDiff = (newest.time - oldest.time) / 60_000; // minutes
          const countDiff = newest.count - oldest.count;
          if (timeDiff > 0 && countDiff >= 0) {
            const perMin = Math.round(countDiff / timeDiff);
            setRate(perMin);
            if (countDiff > 0) setPulse(true);
          }
        }
      } catch {
        // API unreachable
      }
    }

    poll();
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isAuthenticated]);

  // WebSocket events also trigger pulse
  const handleObservation = useCallback(() => setPulse(true), []);
  useSocketEvent('score_update', handleObservation);
  useSocketEvent('new_alert', handleObservation);
  useSocketEvent('campaign_alert', handleObservation);

  // Reset pulse
  useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(false), 600);
    return () => clearTimeout(t);
  }, [pulse]);

  const isConnected = status === 'connected';

  return (
    <div
      className="flex items-center gap-2"
      title={`${rate} obs/min${total != null ? ` (${total.toLocaleString()} total)` : ''}`}
    >
      <span className="relative flex h-2 w-2">
        {pulse && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${
            rate > 0 ? 'bg-cyan-400' : isConnected ? 'bg-emerald-500' : 'bg-gray-600'
          }`}
        />
      </span>
      <span className="text-[11px] font-mono tabular-nums text-content-secondary">
        <span
          className={`font-semibold transition-colors duration-300 ${rate > 0 ? 'text-cyan-400' : 'text-content-secondary'}`}
        >
          {rate}
        </span>
        <span className="text-content-muted"> obs/min</span>
      </span>
    </div>
  );
}
