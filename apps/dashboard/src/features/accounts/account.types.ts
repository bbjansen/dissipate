/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
export interface Account {
  id: string;
  platform_author_id: string;
  platform: string;
  pseudonym: string;
  /**
   * Threat scores are SERVER enrichment (tier-2+). They are absent on the
   * local base an extension-only user sees; the threat helpers below all
   * null-coalesce to 0 so a missing score reads as "low / not yet scored".
   */
  automation_score?: number;
  coordination_score?: number;
  bot_score?: number;
  observation_count: number;
  first_seen_at: string;
  last_seen_at: string;
  posting_regularity?: number;
  burst_score?: number;
  /** Local-only counts the extension observes directly. */
  followers?: number | null;
  following?: number | null;
  /** Which source produced this row — drives "connect for more" affordances. */
  source?: 'local' | 'enriched';
}

export interface AccountListResponse {
  items: Account[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Per-observation shape from `GET /accounts/{id}/observations`. That endpoint
 * returns the full observation entity (no column projection), so every
 * enrichment column the cognitive worker writes is available here — keep this
 * aligned to the entity rather than adding a mapper. `observation_id` is the
 * primary key returned by the API; there is no bare `id` in the payload.
 */
export interface Observation {
  observation_id: string;
  observed_at: string;
  obs_type: string;
  text_excerpt: string;
  language?: string | null;
  likes: number;
  reposts: number;
  replies: number;
  quotes?: number;
  views?: number;
  hashtags?: string[];
  // ── Narrative & core enrichment ──────────────────────────────
  narrative_domain?: string | null;
  narrative_topic?: string | null;
  emotional_valence?: string | null;
  cc_sentiment?: string | null;
  tone_labels?: string[] | null;
  key_claims?: string[] | null;
  manipulation_tactics?: string[] | null;
  // ── Threat & actor ───────────────────────────────────────────
  threat_level?: string | null;
  threat_actor_type?: string | null;
  geographic_signals?: string | null;
  // ── Author demographics ──────────────────────────────────────
  author_age_range?: string | null;
  author_gender_signals?: string | null;
  author_socioeconomic?: string | null;
  author_education_level?: string | null;
}

export interface Edge {
  source_platform_author_id: string;
  target_platform_author_id: string;
  edge_type: string;
  weight: number | string;
  window_start?: string;
  window_end?: string;
}

export interface ScoreSnapshot {
  automation_score: number;
  coordination_score: number;
  computed_at: string;
}

export interface AccountCampaign {
  campaign_id: string;
  name: string | null;
  slug: string | null;
  status: string;
  coordination_score: number;
  account_count: number;
  first_activity_at: string;
  last_activity_at: string;
}

export interface AccountEntity {
  entity_id: string;
  entity_type: string;
  name: string;
  mention_count: number;
}

export type ScoreTier = 'watcher' | 'scout' | 'hunter' | 'sentinel' | 'guardian';

export function getScoreTier(score: number): ScoreTier {
  if (score >= 0.95) return 'guardian';
  if (score >= 0.8) return 'sentinel';
  if (score >= 0.6) return 'hunter';
  if (score >= 0.3) return 'scout';
  return 'watcher';
}

export const TIER_CONFIG: Record<ScoreTier, { label: string; cls: string }> = {
  watcher: { label: 'Watcher', cls: 'bg-slate-600 text-slate-200' },
  scout: { label: 'Scout', cls: 'bg-yellow-700 text-yellow-200' },
  hunter: { label: 'Hunter', cls: 'bg-orange-700 text-orange-200' },
  sentinel: { label: 'Sentinel', cls: 'bg-red-700 text-red-200' },
  guardian: { label: 'Guardian', cls: 'bg-purple-700 text-purple-200' },
};

export const PLATFORMS = [
  'x_twitter',
  'reddit',
  'facebook',
  'instagram',
  'telegram',
  'youtube',
  'tiktok',
  'bluesky',
  'mastodon',
  'threads',
];

export type ThreatLevel = 'low' | 'moderate' | 'elevated' | 'critical';

export function getThreatLevel(account: Account): ThreatLevel {
  const maxScore = Math.max(account.automation_score ?? 0, account.coordination_score ?? 0);
  if (maxScore >= 0.8) return 'critical';
  if (maxScore >= 0.6) return 'elevated';
  if (maxScore >= 0.3) return 'moderate';
  return 'low';
}

export const THREAT_COLORS: Record<
  ThreatLevel,
  { row: string; text: string; border: string; bg: string }
> = {
  low: {
    row: 'bg-gray-950',
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    bg: 'bg-emerald-500',
  },
  moderate: {
    row: 'bg-amber-950/20',
    text: 'text-amber-400',
    border: 'border-amber-500/30',
    bg: 'bg-amber-500',
  },
  elevated: {
    row: 'bg-red-950/20',
    text: 'text-red-400',
    border: 'border-red-500/30',
    bg: 'bg-red-500',
  },
  critical: {
    row: 'bg-red-950/40',
    text: 'text-red-300',
    border: 'border-red-400/40',
    bg: 'bg-red-400',
  },
};

export const PLATFORM_BADGES: Record<string, { bg: string; text: string; dot: string }> = {
  x_twitter: { bg: 'bg-sky-900/60', text: 'text-sky-300', dot: 'bg-sky-400' },
  reddit: { bg: 'bg-orange-900/60', text: 'text-orange-300', dot: 'bg-orange-400' },
  facebook: { bg: 'bg-blue-900/60', text: 'text-blue-300', dot: 'bg-blue-400' },
  instagram: { bg: 'bg-pink-900/60', text: 'text-pink-300', dot: 'bg-pink-400' },
  telegram: { bg: 'bg-cyan-900/60', text: 'text-cyan-300', dot: 'bg-cyan-400' },
  youtube: { bg: 'bg-red-900/60', text: 'text-red-300', dot: 'bg-red-400' },
  tiktok: { bg: 'bg-fuchsia-900/60', text: 'text-fuchsia-300', dot: 'bg-fuchsia-400' },
  bluesky: { bg: 'bg-blue-900/60', text: 'text-blue-300', dot: 'bg-blue-400' },
  mastodon: { bg: 'bg-indigo-900/60', text: 'text-indigo-300', dot: 'bg-indigo-400' },
  threads: { bg: 'bg-gray-800/60', text: 'text-gray-300', dot: 'bg-gray-400' },
};

export function truncateHash(hash: string | null | undefined): string {
  if (!hash) return '--';
  if (hash.length <= 14) return hash;
  return `${hash.slice(0, 8)}\u2026${hash.slice(-4)}`;
}

export function formatRelativeTime(dateString: string): string {
  const now = Date.now();
  const then = new Date(dateString).getTime();
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths}mo ago`;
}

export function getRiskSummary(account: Account): {
  label: string;
  description: string;
  level: ThreatLevel;
} {
  const auto = account.automation_score ?? 0;
  const coord = account.coordination_score ?? 0;
  const threat = getThreatLevel(account);

  if (auto >= 0.8 && coord >= 0.8) {
    return {
      label: 'Coordinated Bot',
      description:
        'High automation and coordination signals indicate a bot operating as part of a coordinated network.',
      level: threat,
    };
  }
  if (auto >= 0.8) {
    return {
      label: 'Automated Account',
      description:
        'Strong automation indicators detected. Behavior patterns suggest non-human operation.',
      level: threat,
    };
  }
  if (coord >= 0.8) {
    return {
      label: 'Coordinated Actor',
      description:
        'High coordination score indicates participation in synchronized campaigns with other accounts.',
      level: threat,
    };
  }
  if (auto >= 0.6 || coord >= 0.6) {
    return {
      label: 'Suspicious Activity',
      description:
        'Elevated scores warrant further investigation. Some behavioral anomalies detected.',
      level: threat,
    };
  }
  if (auto >= 0.3 || coord >= 0.3) {
    return {
      label: 'Low-level Anomalies',
      description: 'Minor behavioral signals detected. Monitor for escalation.',
      level: threat,
    };
  }
  return {
    label: 'Normal Behavior',
    description: 'No significant anomalies detected. Account activity appears organic.',
    level: threat,
  };
}
