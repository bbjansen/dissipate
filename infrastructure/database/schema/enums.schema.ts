// src/infrastructure/database/schema/enums.schema.ts
import { pgEnum } from 'drizzle-orm/pg-core';

export const platformTypeEnum = pgEnum('platform_type', [
  'x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok',
  'bluesky', 'telegram', 'youtube', 'mastodon', 'other',
]);

export const observationTypeEnum = pgEnum('observation_type', [
  'post', 'reply', 'repost', 'quote', 'comment',
  'media', 'thread', 'poll', 'live', 'story', 'other',
]);

export const sentimentLabelEnum = pgEnum('sentiment_label', [
  'positive', 'negative', 'neutral', 'mixed', 'unknown',
]);

export const campaignStatusEnum = pgEnum('campaign_status', [
  'candidate', 'detected', 'under_review', 'confirmed', 'disputed',
  'superseded', 'retracted', 'archived',
]);

export const trustTierEnum = pgEnum('trust_tier', [
  'unverified', 'provisional', 'trusted', 'verified', 'institutional',
]);

export const edgeTypeEnum = pgEnum('edge_type', [
  'replies_to', 'reposts', 'quotes', 'mentions',
  'co_posts_text', 'co_posts_url', 'co_posts_hashtag', 'co_posts_media',
  'co_replies_target', 'co_timing', 'follows',
  'identity_match', 'amplifies', 'semantic_similarity', 'image_similarity',
]);

export const stegoTriageEnum = pgEnum('stego_triage', [
  'not_checked', 'clean', 'suspicious', 'confirmed_payload', 'false_positive',
]);
