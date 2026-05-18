'use client'

import { useState, useMemo, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import type { CampaignDto, SignalFlag } from './campaign.types'

interface Props {
  campaign: CampaignDto
  campaignId: string
}

type IOCCategory = 'account' | 'hashtag' | 'url' | 'pattern'

interface IOCEntry {
  category: IOCCategory
  value: string
  context?: string
}

interface ObservationDto {
  id: string
  author_pseudonym: string
  platform: string
  timestamp: string
  text_excerpt: string
  coordination_signals: string[]
  is_hypothetical: boolean
}

const CATEGORY_CONFIG: Record<IOCCategory, { label: string; className: string; icon: string }> = {
  account: {
    label: 'Account',
    className: 'bg-blue-500/10 text-blue-400 ring-blue-500/20',
    icon: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
  },
  hashtag: {
    label: 'Hashtag',
    className: 'bg-violet-500/10 text-violet-400 ring-violet-500/20',
    icon: 'M5.25 8.25h15m-16.5 7.5h15m-1.8-13.5l-3.9 19.5m-2.1-19.5l-3.9 19.5',
  },
  url: {
    label: 'URL',
    className: 'bg-cyan-500/10 text-cyan-400 ring-cyan-500/20',
    icon: 'M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.86-2.54a4.5 4.5 0 00-6.364-6.364L4.5 8.257m9.86-2.54l4.5 4.5',
  },
  pattern: {
    label: 'Pattern',
    className: 'bg-amber-500/10 text-amber-400 ring-amber-500/20',
    icon: 'M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0020.25 18V6A2.25 2.25 0 0018 3.75H6A2.25 2.25 0 003.75 6v12A2.25 2.25 0 006 20.25z',
  },
}

function extractCoordinationPatterns(signals: SignalFlag[], accountCount: number): string[] {
  const patterns: string[] = []

  for (const signal of signals) {
    const peerCount = signal.peer_count ?? signal.peer_ids?.length ?? 0
    const confidence = Math.round(signal.confidence * 100)

    switch (signal.type) {
      case 'temporal_co_action':
      case 'co_timing':
        if (peerCount > 0) {
          patterns.push(`Temporal coordination: posting within synchronised window across ${peerCount} accounts (${confidence}% confidence)`)
        } else {
          patterns.push(`Temporal coordination detected (${confidence}% confidence)`)
        }
        break
      case 'co_text_paraphrase':
      case 'co_posts_text':
        patterns.push(`Text-level coordination: paraphrased content across ${peerCount || accountCount} accounts (${confidence}% confidence)`)
        break
      case 'burst':
        patterns.push(`Burst activity: coordinated posting spike across ${peerCount || accountCount} accounts (${confidence}% confidence)`)
        break
      case 'leiden_community':
        if (signal.edge_density) {
          patterns.push(`Network community: Leiden cluster with ${Math.round(signal.edge_density * 100)}% edge density (${confidence}% confidence)`)
        } else {
          patterns.push(`Network community: Leiden cluster detected (${confidence}% confidence)`)
        }
        break
      case 'co_hashtag_variant':
        patterns.push(`Hashtag variant coordination across ${peerCount || accountCount} accounts (${confidence}% confidence)`)
        break
      case 'co_link':
      case 'co_reply':
      case 'co_tweet':
        patterns.push(`Co-${signal.type.replace('co_', '')} coordination across ${peerCount || accountCount} accounts (${confidence}% confidence)`)
        break
      default:
        patterns.push(`${signal.type.replace(/_/g, ' ')} detected (${confidence}% confidence)`)
    }
  }

  return patterns
}

function buildSTIXBundle(iocs: IOCEntry[], campaign: CampaignDto): object {
  const now = new Date().toISOString()
  const bundleId = `bundle--${crypto.randomUUID()}`
  const reportId = `report--${crypto.randomUUID()}`

  const objects: object[] = [
    {
      type: 'report',
      spec_version: '2.1',
      id: reportId,
      created: now,
      modified: now,
      name: campaign.name ?? `Campaign ${campaign.slug}`,
      description: campaign.public_summary ?? 'Coordinated inauthentic behavior campaign',
      report_types: ['campaign'],
      published: now,
      object_refs: [] as string[],
    },
  ]

  const objectRefs: string[] = []

  for (const ioc of iocs) {
    const objId = `indicator--${crypto.randomUUID()}`
    let pattern = ''
    let indicatorTypes: string[] = ['malicious-activity']

    switch (ioc.category) {
      case 'account':
        pattern = `[user-account:display_name = '${ioc.value.replace(/'/g, "\\'")}']`
        indicatorTypes = ['attribution']
        break
      case 'hashtag':
        pattern = `[artifact:payload_bin = '${ioc.value.replace(/'/g, "\\'")}']`
        indicatorTypes = ['malicious-activity']
        break
      case 'url':
        pattern = `[url:value = '${ioc.value.replace(/'/g, "\\'")}']`
        indicatorTypes = ['malicious-activity']
        break
      case 'pattern':
        pattern = `[note:content = '${ioc.value.replace(/'/g, "\\'")}']`
        indicatorTypes = ['anomalous-activity']
        break
    }

    objects.push({
      type: 'indicator',
      spec_version: '2.1',
      id: objId,
      created: now,
      modified: now,
      name: ioc.value,
      description: ioc.context ?? `IOC extracted from campaign ${campaign.slug}`,
      indicator_types: indicatorTypes,
      pattern,
      pattern_type: 'stix',
      valid_from: campaign.first_activity_at,
      valid_until: campaign.last_activity_at,
    })

    objectRefs.push(objId)
  }

  // Set object_refs on the report
  ;(objects[0] as Record<string, unknown>).object_refs = objectRefs

  // Add campaign indicator
  const campaignObjId = `campaign--${crypto.randomUUID()}`
  objects.push({
    type: 'campaign',
    spec_version: '2.1',
    id: campaignObjId,
    created: now,
    modified: now,
    name: campaign.name ?? `Campaign ${campaign.slug}`,
    description: campaign.public_summary ?? undefined,
    first_seen: campaign.first_activity_at,
    last_seen: campaign.last_activity_at,
  })
  objectRefs.push(campaignObjId)

  return {
    type: 'bundle',
    id: bundleId,
    objects,
  }
}

function downloadJSON(data: object, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function IOCPanel({ campaign, campaignId }: Props) {
  const [copied, setCopied] = useState(false)
  const [activeFilter, setActiveFilter] = useState<IOCCategory | 'all'>('all')

  const { data: observations = [] } = useQuery<ObservationDto[]>({
    queryKey: ['campaign-observations', campaignId],
    queryFn: () => apiClient<ObservationDto[]>(`/v1/campaigns/${campaignId}/observations`),
    staleTime: 60_000,
  })

  const iocs = useMemo<IOCEntry[]>(() => {
    const entries: IOCEntry[] = []
    const seen = new Set<string>()

    // Account pseudonyms from observations
    for (const obs of observations) {
      const key = `account:${obs.author_pseudonym}`
      if (!seen.has(key)) {
        seen.add(key)
        entries.push({
          category: 'account',
          value: obs.author_pseudonym,
          context: `Platform: ${obs.platform}`,
        })
      }
    }

    // Hashtags
    for (const h of campaign.primary_hashtags ?? []) {
      const key = `hashtag:#${h}`
      if (!seen.has(key)) {
        seen.add(key)
        entries.push({
          category: 'hashtag',
          value: `#${h}`,
        })
      }
    }

    // URLs
    for (const u of campaign.primary_urls ?? []) {
      const key = `url:${u}`
      if (!seen.has(key)) {
        seen.add(key)
        entries.push({
          category: 'url',
          value: u,
        })
      }
    }

    // Coordination patterns from signal flags
    const patterns = extractCoordinationPatterns(
      campaign.signal_flags ?? [],
      campaign.account_count ?? 0,
    )
    for (const p of patterns) {
      const key = `pattern:${p}`
      if (!seen.has(key)) {
        seen.add(key)
        entries.push({
          category: 'pattern',
          value: p,
        })
      }
    }

    return entries
  }, [observations, campaign])

  const filteredIOCs = useMemo(
    () => activeFilter === 'all' ? iocs : iocs.filter(i => i.category === activeFilter),
    [iocs, activeFilter],
  )

  const categoryCounts = useMemo(() => {
    const counts: Record<IOCCategory, number> = { account: 0, hashtag: 0, url: 0, pattern: 0 }
    for (const ioc of iocs) counts[ioc.category]++
    return counts
  }, [iocs])

  const handleCopyAll = useCallback(async () => {
    const text = filteredIOCs
      .map(i => `[${CATEGORY_CONFIG[i.category].label}] ${i.value}${i.context ? ` (${i.context})` : ''}`)
      .join('\n')
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [filteredIOCs])

  const handleExportSTIX = useCallback(() => {
    const bundle = buildSTIXBundle(iocs, campaign)
    downloadJSON(bundle, `ioc-stix-${campaign.slug}.json`)
  }, [iocs, campaign])

  const handleCopySingle = useCallback(async (value: string) => {
    await navigator.clipboard.writeText(value)
  }, [])

  if (iocs.length === 0) {
    return (
      <section
        aria-label="Indicators of compromise"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15">
            <svg className="h-3.5 w-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
            </svg>
          </div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Indicators of Compromise
          </h3>
        </div>
        <div className="flex h-24 flex-col items-center justify-center text-center">
          <p className="text-sm text-gray-500">No IOCs extracted yet</p>
          <p className="mt-1 text-xs text-gray-600">
            Indicators will appear as observations and signals are processed
          </p>
        </div>
      </section>
    )
  }

  return (
    <section
      aria-label="Indicators of compromise"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15">
            <svg className="h-3.5 w-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
            </svg>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Indicators of Compromise
            </h3>
            <p className="text-[10px] font-mono text-gray-600">
              Machine-readable threat indicators
            </p>
          </div>
        </div>
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium tabular-nums text-gray-400">
          {iocs.length} IOC{iocs.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-gray-800 bg-gray-900/60 p-0.5 w-fit">
        <button
          onClick={() => setActiveFilter('all')}
          className={`rounded-md px-3 py-1 text-[10px] font-medium transition-all ${
            activeFilter === 'all'
              ? 'bg-gray-700 text-white shadow-sm'
              : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          All ({iocs.length})
        </button>
        {(Object.keys(CATEGORY_CONFIG) as IOCCategory[]).map(cat => (
          <button
            key={cat}
            onClick={() => setActiveFilter(cat)}
            disabled={categoryCounts[cat] === 0}
            className={`rounded-md px-3 py-1 text-[10px] font-medium transition-all ${
              activeFilter === cat
                ? 'bg-gray-700 text-white shadow-sm'
                : categoryCounts[cat] > 0
                  ? 'text-gray-500 hover:text-gray-300'
                  : 'text-gray-700 cursor-not-allowed'
            }`}
          >
            {CATEGORY_CONFIG[cat].label} ({categoryCounts[cat]})
          </button>
        ))}
      </div>

      {/* IOC list */}
      <div className="max-h-64 space-y-1 overflow-y-auto pr-1 scrollbar-thin">
        {filteredIOCs.map((ioc, idx) => {
          const cfg = CATEGORY_CONFIG[ioc.category]
          return (
            <div
              key={`${ioc.category}-${idx}`}
              className="group flex items-center gap-2 rounded-md bg-gray-800/30 px-3 py-2 transition-colors hover:bg-gray-800/50"
            >
              <svg
                className={`h-3.5 w-3.5 shrink-0 ${cfg.className.split(' ')[1]}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d={cfg.icon} />
              </svg>
              <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ${cfg.className}`}>
                {cfg.label}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-300" title={ioc.value}>
                {ioc.value}
              </span>
              {ioc.context && (
                <span className="hidden shrink-0 text-[10px] text-gray-600 lg:block">
                  {ioc.context}
                </span>
              )}
              <button
                onClick={() => handleCopySingle(ioc.value)}
                className="shrink-0 rounded p-1 text-gray-600 opacity-0 transition-all hover:bg-gray-700 hover:text-gray-300 group-hover:opacity-100"
                title="Copy to clipboard"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
                </svg>
              </button>
            </div>
          )
        })}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={handleCopyAll}
          className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
          </svg>
          {copied ? 'Copied!' : 'Copy All IOCs'}
        </button>
        <button
          onClick={handleExportSTIX}
          className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          Export as STIX
        </button>
      </div>
    </section>
  )
}
