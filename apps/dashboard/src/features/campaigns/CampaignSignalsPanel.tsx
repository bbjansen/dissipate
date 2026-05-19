'use client'

import type { SignalFlag } from './campaign.types'
import { THREAT_COLORS, getThreatLevel } from './campaign.types'

interface Props {
  signals: SignalFlag[]
}

const SIGNAL_LABELS: Record<string, string> = {
  co_tweet: 'Co-Tweet',
  co_link: 'Co-Link',
  co_reply: 'Co-Reply',
  co_text_paraphrase: 'Text Paraphrase',
  co_hashtag_variant: 'Hashtag Variant',
  burst: 'Burst',
  temporal_co_action: 'Temporal Co-Action',
  leiden_community: 'Leiden Community',
}

const SIGNAL_STYLES: Record<string, { bg: string; text: string; ring: string }> = {
  co_text_paraphrase: {
    bg: 'bg-violet-500/10',
    text: 'text-violet-400',
    ring: 'ring-violet-500/20',
  },
  co_hashtag_variant: {
    bg: 'bg-teal-500/10',
    text: 'text-teal-400',
    ring: 'ring-teal-500/20',
  },
  burst: {
    bg: 'bg-red-500/10',
    text: 'text-red-400',
    ring: 'ring-red-500/20',
  },
  leiden_community: {
    bg: 'bg-amber-500/10',
    text: 'text-amber-400',
    ring: 'ring-amber-500/20',
  },
  temporal_co_action: {
    bg: 'bg-orange-500/10',
    text: 'text-orange-400',
    ring: 'ring-orange-500/20',
  },
}

const DEFAULT_SIGNAL_STYLE = {
  bg: 'bg-cyan-500/10',
  text: 'text-cyan-400',
  ring: 'ring-cyan-500/20',
}

function getSignalStyle(type: string) {
  return SIGNAL_STYLES[type] ?? DEFAULT_SIGNAL_STYLE
}

export function CampaignSignalsPanel({ signals }: Props) {
  if (!signals || signals.length === 0) {
    return (
      <section
        aria-label="Detection signals"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
      >
        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Detection Signals
        </h3>
        <div className="flex h-32 flex-col items-center justify-center text-center">
          <svg
            className="mb-2 h-8 w-8 text-gray-700"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.348 14.652a3.75 3.75 0 010-5.304m5.304 0a3.75 3.75 0 010 5.304m-7.425 2.121a6.75 6.75 0 010-9.546m9.546 0a6.75 6.75 0 010 9.546M5.106 18.894c-3.808-3.808-3.808-9.98 0-13.788m13.788 0c3.808 3.808 3.808 9.98 0 13.788M12 12h.008v.008H12V12zm0 0a.375.375 0 11-.001-.001.375.375 0 01.001.001z"
            />
          </svg>
          <p className="text-xs text-gray-500">No detection signals recorded</p>
          <p className="mt-1 text-xs text-gray-600">
            Signals will appear as the detection pipeline processes observations
          </p>
        </div>
      </section>
    )
  }

  // Group signals by type
  const grouped = signals.reduce<Record<string, SignalFlag[]>>((acc, sig) => {
    const key = sig.type
    if (!acc[key]) acc[key] = []
    acc[key].push(sig)
    return acc
  }, {})

  return (
    <section
      aria-label="Detection signals"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Detection Signals
        </h3>
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-gray-400">
          {signals.length} signal{signals.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="space-y-3">
        {Object.entries(grouped).map(([type, flags]) => {
          const style = getSignalStyle(type)
          const label = SIGNAL_LABELS[type] ?? type.replace(/_/g, ' ')
          const bestConfidence = Math.max(...flags.map(f => f.confidence))
          const totalPeers = flags.reduce((sum, f) => {
            const count = f.peer_count ?? f.peer_ids?.length ?? 0
            return sum + count
          }, 0)
          const threatLevel = getThreatLevel(bestConfidence)

          return (
            <div
              key={type}
              className="rounded-md bg-white/[0.02] p-3 space-y-2 hover:bg-white/[0.04] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${style.bg} ${style.text} ${style.ring}`}
                  >
                    {label}
                  </span>
                  {flags.length > 1 && (
                    <span className="text-[10px] text-gray-500">
                      x{flags.length}
                    </span>
                  )}
                </div>
                {totalPeers > 0 && (
                  <span className="shrink-0 text-xs text-gray-500">
                    {totalPeers} peer{totalPeers !== 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {/* Confidence bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500">Confidence</span>
                  <span className="font-mono font-medium" style={{ color: THREAT_COLORS[threatLevel] }}>
                    {Math.round(bestConfidence * 100)}%
                  </span>
                </div>
                <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-gray-800">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.round(bestConfidence * 100)}%`,
                      backgroundColor: THREAT_COLORS[threatLevel],
                    }}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
