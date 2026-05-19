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
  text: 'text-accent',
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
        className="space-y-5"
      >
        <div className="flex h-32 flex-col items-center justify-center text-center">
          <p className="text-xs text-content-muted">No detection signals recorded</p>
          <p className="mt-1 text-xs text-content-muted">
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
      className="space-y-5"
    >
      <div className="flex items-center justify-end">
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-content-secondary">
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
                    <span className="text-[10px] text-content-muted">
                      x{flags.length}
                    </span>
                  )}
                </div>
                {totalPeers > 0 && (
                  <span className="shrink-0 text-xs text-content-muted">
                    {totalPeers} peer{totalPeers !== 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {/* Confidence bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-content-muted">Confidence</span>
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
