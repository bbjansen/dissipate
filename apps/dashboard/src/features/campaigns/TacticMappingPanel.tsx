'use client'

import type { CampaignDto, SignalFlag } from './campaign.types'

interface Props {
  campaign: CampaignDto
}

interface Tactic {
  id: string
  name: string
  /** SVG path for the icon */
  icon: string
  /** Coordination types and signal flags that map to this tactic */
  matchKeys: string[]
  description: string
}

const TACTICS: Tactic[] = [
  {
    id: 'develop_personas',
    name: 'Develop Personas',
    icon: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
    matchKeys: ['identity_match', 'co_account_creation', 'shared_profile_attributes'],
    description: 'Creation or reuse of fake/coordinated identities',
  },
  {
    id: 'content_creation',
    name: 'Content Creation',
    icon: 'M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10',
    matchKeys: ['co_posts_text', 'co_text_paraphrase', 'co_hashtag_variant', 'co_link'],
    description: 'Coordinated generation of narratives, text, or media',
  },
  {
    id: 'amplification',
    name: 'Amplification',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
    matchKeys: ['co_timing', 'temporal_co_action', 'co_tweet', 'co_reply', 'burst', 'co_retweet'],
    description: 'Artificial boosting through coordinated engagement',
  },
  {
    id: 'targeting',
    name: 'Targeting',
    icon: 'M7.5 3.75H6A2.25 2.25 0 003.75 6v1.5M16.5 3.75H18A2.25 2.25 0 0120.25 6v1.5m0 9V18A2.25 2.25 0 0118 20.25h-1.5m-9 0H6A2.25 2.25 0 013.75 18v-1.5M15 12a3 3 0 11-6 0 3 3 0 016 0z',
    matchKeys: ['co_reply', 'co_mention', 'co_target', 'targeted_harassment'],
    description: 'Directed engagement toward specific targets or communities',
  },
  {
    id: 'platform_manipulation',
    name: 'Platform Manipulation',
    icon: 'M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75',
    matchKeys: ['leiden_community', 'network_manipulation', 'algorithm_gaming', 'platform_evasion'],
    description: 'Exploitation of platform algorithms or community structures',
  },
]

function computeTacticMatch(
  tactic: Tactic,
  coordinationTypes: string[],
  signalFlags: SignalFlag[],
): { detected: boolean; confidence: number; matchedSignals: string[] } {
  const allSignalTypes = new Set([
    ...coordinationTypes,
    ...signalFlags.map(s => s.type),
  ])

  const matchedSignals = tactic.matchKeys.filter(k => allSignalTypes.has(k))
  const detected = matchedSignals.length > 0

  if (!detected) {
    return { detected: false, confidence: 0, matchedSignals: [] }
  }

  // Confidence from the best matching signal flag, or proportion of matched keys
  const matchingFlags = signalFlags.filter(s => tactic.matchKeys.includes(s.type))
  const bestFlagConfidence = matchingFlags.length > 0
    ? Math.max(...matchingFlags.map(f => f.confidence))
    : 0

  const coverageConfidence = matchedSignals.length / tactic.matchKeys.length

  const confidence = Math.max(bestFlagConfidence, coverageConfidence)

  return { detected, confidence, matchedSignals }
}

function ConfidenceDots({ confidence }: { confidence: number }) {
  const filled = Math.max(1, Math.round(confidence * 5))
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${
            i < filled ? 'bg-cyan-400' : 'bg-gray-700'
          }`}
        />
      ))}
    </div>
  )
}

export function TacticMappingPanel({ campaign }: Props) {
  const coordinationTypes = campaign.coordination_types ?? []
  const signalFlags = campaign.signal_flags ?? []

  const tacticResults = TACTICS.map(tactic => ({
    tactic,
    ...computeTacticMatch(tactic, coordinationTypes, signalFlags),
  }))

  const detectedCount = tacticResults.filter(r => r.detected).length

  return (
    <section
      aria-label="Tactic mapping"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-4 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500/15">
            <svg
              className="h-3.5 w-3.5 text-violet-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Tactic Mapping
            </h3>
            <p className="text-[10px] font-mono text-gray-600">
              IO tactics framework
            </p>
          </div>
        </div>
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-gray-400">
          {detectedCount}/{TACTICS.length} detected
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {tacticResults.map(({ tactic, detected, confidence, matchedSignals }) => (
          <div
            key={tactic.id}
            className={`relative rounded-lg border p-3 transition-all ${
              detected
                ? 'border-gray-700 bg-gray-800/50'
                : 'border-gray-800/50 bg-gray-900/30 opacity-40'
            }`}
          >
            {/* Icon and name */}
            <div className="flex items-center gap-2 mb-2">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  detected ? 'bg-cyan-500/10' : 'bg-gray-800/60'
                }`}
              >
                <svg
                  className={`h-4 w-4 ${detected ? 'text-cyan-400' : 'text-gray-600'}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d={tactic.icon} />
                </svg>
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-semibold leading-tight ${detected ? 'text-white' : 'text-gray-600'}`}>
                  {tactic.name}
                </p>
              </div>
            </div>

            {/* Description */}
            <p className={`text-[10px] leading-relaxed mb-2 ${detected ? 'text-gray-500' : 'text-gray-700'}`}>
              {tactic.description}
            </p>

            {/* Confidence dots and matched signals */}
            {detected ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-gray-500">Confidence</span>
                  <ConfidenceDots confidence={confidence} />
                </div>
                {matchedSignals.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {matchedSignals.map(sig => (
                      <span
                        key={sig}
                        className="rounded bg-cyan-500/10 px-1 py-0.5 text-[9px] font-mono text-cyan-400 ring-1 ring-cyan-500/20"
                      >
                        {sig.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-gray-700">Not detected</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
