/**
 * Postgres enum values shared across entities.
 * Names match the canonical Drizzle schema at `infrastructure/database/schema/enums.schema.ts`.
 *
 * IMPORTANT: When adding/changing values, update the matching DDL migration —
 * TypeORM `synchronize` is permanently disabled.
 */

export const PLATFORM_TYPE_VALUES = [
  'x_twitter',
  'reddit',
  'facebook',
  'instagram',
  'tiktok',
  'bluesky',
  'telegram',
  'youtube',
  'mastodon',
  'other',
] as const;
export type PlatformType = (typeof PLATFORM_TYPE_VALUES)[number];

export const OBSERVATION_TYPE_VALUES = [
  'post',
  'reply',
  'repost',
  'quote',
  'comment',
  'media',
  'thread',
  'poll',
  'live',
  'story',
  'other',
] as const;
export type ObservationType = (typeof OBSERVATION_TYPE_VALUES)[number];

export const SENTIMENT_LABEL_VALUES = [
  'positive',
  'negative',
  'neutral',
  'mixed',
  'unknown',
] as const;
export type SentimentLabel = (typeof SENTIMENT_LABEL_VALUES)[number];

export const CAMPAIGN_STATUS_VALUES = [
  'candidate',
  'detected',
  'under_review',
  'confirmed',
  'disputed',
  'superseded',
  'retracted',
  'archived',
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUS_VALUES)[number];

export const TRUST_TIER_VALUES = [
  'unverified',
  'provisional',
  'trusted',
  'verified',
  'institutional',
] as const;
export type TrustTier = (typeof TRUST_TIER_VALUES)[number];

export const EDGE_TYPE_VALUES = [
  'replies_to',
  'reposts',
  'quotes',
  'mentions',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'co_timing',
  'follows',
  'identity_match',
  'amplifies',
  'semantic_similarity',
  'image_similarity',
] as const;
export type EdgeType = (typeof EDGE_TYPE_VALUES)[number];

export const STEGO_TRIAGE_VALUES = [
  'not_checked',
  'clean',
  'suspicious',
  'confirmed_payload',
  'false_positive',
] as const;
export type StegoTriage = (typeof STEGO_TRIAGE_VALUES)[number];
