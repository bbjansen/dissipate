// SPDX-License-Identifier: AGPL-3.0-only

export type PlatformType =
  | 'x_twitter' | 'reddit' | 'facebook'
  | 'bluesky'   | 'mastodon' | 'telegram';

export type ObservationType =
  | 'post' | 'reply' | 'repost' | 'quote'
  | 'comment' | 'media' | 'thread' | 'poll';

export type CampaignStatus =
  | 'detected' | 'under_review' | 'confirmed'
  | 'disputed' | 'superseded'   | 'retracted' | 'archived';

export type AlertType    = 'score_update' | 'campaign_alert' | 'model_update';
export type EntityType   = 'account' | 'observation' | 'campaign';
export type SeverityType = 'low' | 'medium' | 'high' | 'critical';
export type UserTier     = 'tier1' | 'tier2' | 'tier3';
