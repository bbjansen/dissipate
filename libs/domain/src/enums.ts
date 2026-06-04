// SPDX-License-Identifier: AGPL-3.0-only

export type PlatformType =
  | 'x_twitter'
  | 'reddit'
  | 'facebook'
  | 'bluesky'
  | 'mastodon'
  | 'telegram';

export type ObservationType =
  | 'post'
  | 'reply'
  | 'repost'
  | 'quote'
  | 'comment'
  | 'media'
  | 'thread'
  | 'poll';

export type CampaignStatus =
  | 'candidate'
  | 'detected'
  | 'under_review'
  | 'confirmed'
  | 'disputed'
  | 'retracted'
  | 'superseded'
  | 'archived';

export type CoordinationType =
  | 'temporal_co_action'
  | 'co_tweet'
  | 'co_link'
  | 'co_reply'
  | 'burst'
  | 'account_age_cluster'
  | 'media_fingerprint'
  | 'cross_platform_identity'
  | 'narrative_cluster';

export type DetectionWindow = '24h' | '7d' | '30d';

export type DetectionAlgorithm = 'leiden' | 'density_walk' | 'cascade' | 'cross_platform';

export type GuardianDecision = 'confirmed' | 'retracted' | 'abstained' | 'escalated';

export type RecusalStatus = 'active' | 'recused';

export type AlertType = 'score_update' | 'campaign_alert' | 'model_update';
export type EntityType = 'account' | 'observation' | 'campaign';
export type SeverityType = 'low' | 'medium' | 'high' | 'critical';
export type UserTier = 'tier1' | 'tier2' | 'tier3';
