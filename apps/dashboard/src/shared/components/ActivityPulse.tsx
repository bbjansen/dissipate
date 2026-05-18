'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSocketEvent } from '@/shared/hooks/useSocket.hook'
import { useSocket } from '@/shared/hooks/useSocket.hook'

const WINDOW_MS = 60_000 // 1-minute rolling window

export function ActivityPulse() {
  const { status } = useSocket()
  const timestampsRef = useRef<number[]>([])
  const [rate, setRate] = useState(0)
  const [pulse, setPulse] = useState(false)

  // Prune old timestamps and update the displayed rate every second
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      timestampsRef.current = timestampsRef.current.filter(t => now - t < WINDOW_MS)
      setRate(timestampsRef.current.length)
    }, 1_000)
    return () => clearInterval(interval)
  }, [])

  // Handle incoming observation events
  const handleObservation = useCallback(() => {
    timestampsRef.current.push(Date.now())
    setPulse(true)
  }, [])

  // Listen for observation-related socket events
  useSocketEvent('score_update', handleObservation)
  useSocketEvent('new_alert', handleObservation)
  useSocketEvent('campaign_alert', handleObservation)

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
        {isConnected && pulse && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${
            !isConnected
              ? 'bg-gray-600'
              : rate > 0
                ? 'bg-cyan-400'
                : 'bg-emerald-500'
          }`}
        />
      </span>

      {/* Rate counter */}
      <span className="text-[11px] font-mono tabular-nums text-gray-400">
        {isConnected ? (
          <>
            <span className={`font-semibold transition-colors duration-300 ${rate > 0 ? 'text-cyan-400' : 'text-gray-400'}`}>
              {rate}
            </span>
            <span className="text-gray-600"> obs/min</span>
          </>
        ) : (
          <span className="text-gray-600">offline</span>
        )}
      </span>
    </div>
  )
}
