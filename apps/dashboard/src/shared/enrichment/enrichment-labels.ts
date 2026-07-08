/**
 * Central presentation helpers for LLM enrichment fields.
 *
 * The cognitive-enrichment worker writes snake_case enum values onto
 * observations (see services/cognitive-enrichment prompt.py). These helpers
 * turn those raw enums into human labels, colour/severity treatment and
 * lucide icon names so every panel renders them consistently.
 *
 * Sentinel values ('none', 'unclassified', 'unknown') mean "nothing notable"
 * — callers should hide them rather than render them as alarming noise.
 */

/** Enum values that mean "nothing notable" and should be hidden. */
export const ENRICHMENT_SENTINELS: ReadonlySet<string> = new Set([
  'none',
  'unclassified',
  'unknown',
  'und',
  'not_applicable',
  'no_source',
]);

/** True when a scalar enum value is a sentinel / empty and should be hidden. */
export function isSentinel(value: string | null | undefined): boolean {
  return !value || ENRICHMENT_SENTINELS.has(value);
}

/** snake_case / kebab enum → "Title Case" label. */
export function formatEnumLabel(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Filter an enrichment string array down to notable values, dropping the
 * 'none'/'unclassified' sentinels the worker emits when a category is empty.
 */
export function notableValues(values: string[] | null | undefined): string[] {
  if (!values) return [];
  return values.filter((v) => !isSentinel(v));
}

// ── Platform labels ──────────────────────────────────────────────────────

const PLATFORM_LABELS: Readonly<Record<string, string>> = {
  x_twitter: 'X',
  bluesky: 'Bluesky',
  tiktok: 'TikTok',
  youtube: 'YouTube',
};

/** Pretty platform name (x_twitter → "X"), falling back to Title Case. */
export function formatPlatform(platform: string | null | undefined): string {
  if (!platform) return '';
  return PLATFORM_LABELS[platform] ?? formatEnumLabel(platform);
}

// ── Narrative domains ────────────────────────────────────────────────────

export interface DomainMeta {
  /** left-border colour class for feed cards */
  border: string;
  /** badge classes */
  badge: string;
  /** dot colour class for legends */
  dot: string;
  /** chart hex colour */
  hex: string;
  /** lucide icon name (kebab) */
  icon: string;
}

/**
 * Presentation metadata per narrative domain. Domains match the
 * `narrative_domain` enum in the enrichment schema.
 */
/* prettier-ignore */
export const NARRATIVE_DOMAIN_META: Readonly<Record<string, DomainMeta>> = {
  health:     { border: 'border-l-green-500',  badge: 'bg-green-500/15 text-green-400 ring-green-500/20',            dot: 'bg-green-400',  hex: '#22c55e', icon: 'heart-pulse' },
  election:   { border: 'border-l-blue-500',   badge: 'bg-blue-500/15 text-blue-400 ring-blue-500/20',               dot: 'bg-blue-400',   hex: '#3b82f6', icon: 'vote' },
  economic:   { border: 'border-l-amber-500',  badge: 'bg-amber-500/15 text-amber-400 ring-amber-500/20',            dot: 'bg-amber-400',  hex: '#f59e0b', icon: 'trending-up' },
  military:   { border: 'border-l-red-500',    badge: 'bg-red-500/15 text-red-400 ring-red-500/20',                  dot: 'bg-red-400',    hex: '#ef4444', icon: 'shield' },
  technology: { border: 'border-l-purple-500', badge: 'bg-purple-500/15 text-purple-400 ring-purple-500/20',         dot: 'bg-purple-400', hex: '#a855f7', icon: 'cpu' },
  climate:    { border: 'border-l-teal-500',   badge: 'bg-teal-500/15 text-teal-400 ring-teal-500/20',               dot: 'bg-teal-400',   hex: '#14b8a6', icon: 'leaf' },
  education:  { border: 'border-l-indigo-500', badge: 'bg-indigo-500/15 text-indigo-400 ring-indigo-500/20',         dot: 'bg-indigo-400', hex: '#6366f1', icon: 'book-open' },
  justice:    { border: 'border-l-orange-500', badge: 'bg-orange-500/15 text-orange-400 ring-orange-500/20',         dot: 'bg-orange-400', hex: '#f97316', icon: 'scale' },
  identity:   { border: 'border-l-pink-500',   badge: 'bg-pink-500/15 text-pink-400 ring-pink-500/20',               dot: 'bg-pink-400',   hex: '#ec4899', icon: 'users' },
  media:      { border: 'border-l-sky-500',    badge: 'bg-sky-500/15 text-sky-400 ring-sky-500/20',                  dot: 'bg-sky-400',    hex: '#0ea5e9', icon: 'newspaper' },
  governance: { border: 'border-l-violet-500', badge: 'bg-violet-500/15 text-violet-400 ring-violet-500/20',         dot: 'bg-violet-400', hex: '#8b5cf6', icon: 'landmark' },
  other:      { border: 'border-l-gray-600',   badge: 'bg-gray-700/40 text-content-secondary ring-gray-600/20',      dot: 'bg-gray-500',   hex: '#6b7280', icon: 'circle' },
};

export const DEFAULT_DOMAIN_META: DomainMeta = NARRATIVE_DOMAIN_META.other;

export function domainMeta(domain: string | null | undefined): DomainMeta {
  if (!domain) return DEFAULT_DOMAIN_META;
  return NARRATIVE_DOMAIN_META[domain] ?? DEFAULT_DOMAIN_META;
}

// ── Threat level ─────────────────────────────────────────────────────────

export interface ThreatMeta {
  label: string;
  /** badge classes; empty for the 'none' sentinel (hide it) */
  badge: string;
  hex: string;
  /** rank for ordering / max-severity comparisons (0 = none) */
  rank: number;
}

/** `threat_level` enum: none | implicit | veiled | explicit | actionable. */
/* prettier-ignore */
export const THREAT_LEVEL_META: Readonly<Record<string, ThreatMeta>> = {
  none:       { label: 'None',       badge: '',                                                  hex: '#6b7280', rank: 0 },
  implicit:   { label: 'Implicit',   badge: 'bg-amber-500/15 text-amber-400 ring-amber-500/20',  hex: '#f59e0b', rank: 1 },
  veiled:     { label: 'Veiled',     badge: 'bg-orange-500/15 text-orange-400 ring-orange-500/20', hex: '#f97316', rank: 2 },
  explicit:   { label: 'Explicit',   badge: 'bg-red-500/15 text-red-400 ring-red-500/20',        hex: '#ef4444', rank: 3 },
  actionable: { label: 'Actionable', badge: 'bg-red-500/20 text-red-300 ring-red-500/30',        hex: '#f87171', rank: 4 },
};

export function threatMeta(level: string | null | undefined): ThreatMeta {
  if (!level) return THREAT_LEVEL_META.none;
  return THREAT_LEVEL_META[level] ?? THREAT_LEVEL_META.none;
}

// ── Sentiment ────────────────────────────────────────────────────────────

export interface SentimentMeta {
  label: string;
  badge: string;
  hex: string;
}

/** `cc_sentiment` enum: positive | negative | neutral | mixed. */
/* prettier-ignore */
export const SENTIMENT_META: Readonly<Record<string, SentimentMeta>> = {
  positive: { label: 'Positive', badge: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/20', hex: '#10b981' },
  negative: { label: 'Negative', badge: 'bg-red-500/15 text-red-400 ring-red-500/20',             hex: '#ef4444' },
  mixed:    { label: 'Mixed',    badge: 'bg-amber-500/15 text-amber-400 ring-amber-500/20',        hex: '#f59e0b' },
  neutral:  { label: 'Neutral',  badge: 'bg-gray-700/40 text-content-secondary ring-gray-600/20',  hex: '#6b7280' },
};

export function sentimentMeta(sentiment: string | null | undefined): SentimentMeta | null {
  if (!sentiment || sentiment === 'unknown') return null;
  return SENTIMENT_META[sentiment] ?? null;
}

// ── Emotional valence ────────────────────────────────────────────────────

export interface EmotionMeta {
  label: string;
  /** text colour class */
  text: string;
  hex: string;
}

/** `emotional_valence` enum: fear | anger | outrage | hope | neutral | pride. */
/* prettier-ignore */
export const EMOTION_META: Readonly<Record<string, EmotionMeta>> = {
  anger:   { label: 'Anger',   text: 'text-red-400',       hex: '#f87171' },
  outrage: { label: 'Outrage', text: 'text-red-300',       hex: '#fca5a5' },
  fear:    { label: 'Fear',    text: 'text-amber-400',     hex: '#fbbf24' },
  hope:    { label: 'Hope',    text: 'text-emerald-400',   hex: '#34d399' },
  pride:   { label: 'Pride',   text: 'text-blue-400',      hex: '#60a5fa' },
  neutral: { label: 'Neutral', text: 'text-content-muted', hex: '#9ca3af' },
};

export function emotionMeta(emotion: string | null | undefined): EmotionMeta {
  if (!emotion) return EMOTION_META.neutral;
  return EMOTION_META[emotion] ?? EMOTION_META.neutral;
}
