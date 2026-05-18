export type CampaignState =
  | 'candidate'
  | 'detected'
  | 'under_review'
  | 'confirmed'
  | 'disputed'
  | 'retracted'
  | 'archived'
  | 'superseded'

export interface CampaignListItemDto {
  campaign_id: string
  name: string | null
  slug: string
  status: CampaignState
  coordination_score: number
  platforms: string[]
  account_count: number
  observation_count: number | null
  edge_count: number | null
  first_activity_at: string
  last_activity_at: string
  coordination_types: string[]
  confidence_structural?: number | null
  confidence_temporal?: number | null
  confidence_content?: number | null
  confidence_behavioral?: number | null
  detected_by?: string
}

export interface ConfidenceBreakdown {
  structural: number | null
  temporal: number | null
  content: number | null
  behavioral: number | null
}

export interface SignalFlag {
  type: string
  confidence: number
  peer_ids?: string[]
  peer_count?: number
  edge_density?: number
}

export interface CampaignDto extends CampaignListItemDto {
  confidence_structural: number | null
  confidence_temporal: number | null
  confidence_content: number | null
  confidence_behavioral: number | null
  peak_activity_at: string | null
  primary_narratives: string[] | null
  primary_hashtags: string[] | null
  primary_urls: string[] | null
  target_entities: string[] | null
  signal_flags: SignalFlag[] | null
  public_summary: string | null
  detected_by: string
  confirmed_by: string | null
  confirmed_at: string | null
  review_notes: string | null
}

export interface RelatedCampaignDto {
  campaign_id: string
  name: string | null
  slug: string
  status: CampaignState
  coordination_score: number
  platforms: string[]
  primary_narratives: string[] | null
  primary_hashtags: string[] | null
  similarity_score: number
}

/** Threat level derived from coordination_score (0.0 - 1.0) */
export type ThreatLevel = 'high' | 'medium' | 'low'

export function getThreatLevel(score: number): ThreatLevel {
  if (score >= 0.7) return 'high'
  if (score >= 0.4) return 'medium'
  return 'low'
}

export const THREAT_COLORS = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#22c55e',
  info: '#06b6d4',
} as const

export const THREAT_BORDER_CLASSES = {
  high: 'border-l-red-500',
  medium: 'border-l-amber-500',
  low: 'border-l-green-500',
} as const

export const THREAT_TEXT_CLASSES = {
  high: 'text-red-400',
  medium: 'text-amber-400',
  low: 'text-green-400',
} as const

export const THREAT_BG_CLASSES = {
  high: 'bg-red-500',
  medium: 'bg-amber-500',
  low: 'bg-green-500',
} as const

export const PLATFORM_ICONS: Record<string, string> = {
  twitter: 'X',
  facebook: 'FB',
  instagram: 'IG',
  telegram: 'TG',
  youtube: 'YT',
  reddit: 'RD',
  tiktok: 'TK',
  linkedin: 'LI',
  vk: 'VK',
  threads: 'TH',
}

/** Format a timestamp as a human-readable relative string */
export function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return '--'
  const now = Date.now()
  const then = new Date(isoString).getTime()
  const diffMs = now - then
  const diffSec = Math.floor(diffMs / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHr = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHr / 24)

  if (diffSec < 60) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  if (diffHr < 24) return `${diffHr}h ago`
  if (diffDay < 30) return `${diffDay}d ago`
  return new Date(isoString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
