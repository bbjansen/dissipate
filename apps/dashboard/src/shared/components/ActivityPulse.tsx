'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSocketEvent } from '@/shared/hooks/useSocket.hook'
import { useSocket } from '@/shared/hooks/useSocket.hook'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
const POLL_INTERVAL_MS = 15_000 // Poll every 15s
const WINDOW_MS = 60_000 // 1-minute rolling window

export function ActivityPulse() {
  const { status } = useSocket()
  const timestampsRef = useRef<number[]>([])
  const [rate, setRate] = useState(0)
  const [pulse, setPulse] = useState(false)
  const lastCountRef = useRef<number | null>(null)

  // Poll the stats API for recent observation count
  useEffect(() => {
    let active = true

    async function pollRate() {
      try {
        const res = await fetch(`${API_BASE}/v1/stats/overview`)
        if (!res.ok) return
        const data = await res.json()
        const total = data.total_observations ?? data.totalObservations ?? 0
        if (lastCountRef.current !== null) {
          const delta = total - lastCountRef.current
          if (delta > 0) {
            // Convert delta per poll interval to per-minute rate
            const perMinute = Math.round(delta * (60_000 / POLL_INTERVAL_MS))
            if (active) {
              setRate(perMinute)
              setPulse(true)
            }
          }
        }
        lastCountRef.current = total
      } catch {
        // API unreachable — keep last rate
      }
    }

    pollRate()
    const interval = setInterval(pollRate, POLL_INTERVAL_MS)
    return () => { active = false; clearInterval(interval) }
  }, [])

  // Also count WebSocket events (bonus — works when alerts are flowing)
  const handleObservation = useCallback(() => {
    timestampsRef.current.push(Date.now())
    setPulse(true)
  }, [])

  useSocketEvent('score_update', handleObservation)
  useSocketEvent('new_alert', handleObservation)
  useSocketEvent('campaign_alert', handleObservation)

  // Merge WebSocket rate into polled rate
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      timestampsRef.current = timestampsRef.current.filter(t => now - t < WINDOW_MS)
      const wsRate = timestampsRef.current.length
      if (wsRate > 0) {
        setRate(prev => Math.max(prev, wsRate))
      }
    }, 1_000)
    return () => clearInterval(interval)
  }, [])

  // Reset pulse animation
  useEffect(() => {
    if (!pulse) return
    const timeout = setTimeout(() => setPulse(false), 600)
    return () => clearTimeout(timeout)
  }, [pulse])

  const isConnected = status === 'connected'

  return (
    <div className="flex items-center gap-2" title={`${rate} observations per minute`}>
      {/* Pulsing dot */}
      <span className="relative flex h-2 w-2">
        {pulse && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${
            rate > 0
              ? 'bg-cyan-400'
              : isConnected
                ? 'bg-emerald-500'
                : 'bg-gray-600'
          }`}
        />
      </span>

      {/* Rate counter */}
      <span className="text-[11px] font-mono tabular-nums text-gray-400">
        <span className={`font-semibold transition-colors duration-300 ${rate > 0 ? 'text-cyan-400' : 'text-gray-400'}`}>
          {rate}
        </span>
        <span className="text-gray-600"> obs/min</span>
      </span>
    </div>
  )
}
