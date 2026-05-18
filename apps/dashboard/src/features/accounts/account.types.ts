export interface Account {
  id: string
  platform_author_id: string
  platform: string
  pseudonym: string
  automation_score: number
  coordination_score: number
  bot_score: number
  observation_count: number
  first_seen_at: string
  last_seen_at: string
}

export interface AccountListResponse {
  data: Account[]
  meta: { total: number; page: number; limit: number }
}

export interface Observation {
  id: string
  observed_at: string
  obs_type: string
  text_excerpt: string
  likes: number
  reposts: number
  replies: number
}

export interface Edge {
  source_author_id: string
  target_author_id: string
  source_pseudonym?: string
  target_pseudonym?: string
  edge_type: string
  weight: number
  window_start?: string
  window_end?: string
}

export interface ScoreSnapshot {
  automation_score: number
  coordination_score: number
  computed_at: string
}

export type ScoreTier = 'watcher' | 'scout' | 'hunter' | 'sentinel' | 'guardian'

export function getScoreTier(score: number): ScoreTier {
  if (score >= 0.95) return 'guardian'
  if (score >= 0.8) return 'sentinel'
  if (score >= 0.6) return 'hunter'
  if (score >= 0.3) return 'scout'
  return 'watcher'
}

export const TIER_CONFIG: Record<ScoreTier, { label: string; cls: string }> = {
  watcher:  { label: 'Watcher',  cls: 'bg-slate-600 text-slate-200' },
  scout:    { label: 'Scout',    cls: 'bg-yellow-700 text-yellow-200' },
  hunter:   { label: 'Hunter',   cls: 'bg-orange-700 text-orange-200' },
  sentinel: { label: 'Sentinel', cls: 'bg-red-700 text-red-200' },
  guardian: { label: 'Guardian', cls: 'bg-purple-700 text-purple-200' },
}

export const PLATFORMS = ['x_twitter', 'reddit', 'facebook', 'instagram', 'telegram', 'youtube']

export function truncateHash(hash: string): string {
  if (hash.length <= 14) return hash
  return `${hash.slice(0, 8)}...${hash.slice(-4)}`
}

export function formatRelativeTime(dateString: string): string {
  const now = Date.now()
  const then = new Date(dateString).getTime()
  const diffMs = now - then
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  const diffMonths = Math.floor(diffDays / 30)
  return `${diffMonths}mo ago`
}
