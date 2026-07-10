import type { PlatformType, ObservationType } from './platform.types';
export type { ObservationType } from './platform.types';

export interface RawObservation {
  platform: PlatformType;
  platform_post_id: string; // Raw, before pseudonymization
  platform_author_id: string; // Raw handle or ID, before pseudonymization
  observed_at: string; // ISO 8601
  obs_type: ObservationType;
  raw_text: string; // In-flight ONLY — never persisted, discarded after hashing
  text_length: number;
  language?: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[];
  urls: string[];
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  cascade_depth: number;
  cascade_root_id?: string;
  reply_to_id?: string;
  repost_of_id?: string;
  conversation_id?: string;
  source_app?: string;
  possibly_sensitive?: boolean;
  media_keys?: string[];
  media_urls?: string[];
  account_creation_date?: string;
  followers?: number;
  following?: number;
  location?: string;
  collector_session_id: string;
}

// Stored in SQLite after pseudonymization — raw_text has been discarded.
// Field names align with the backend ingest DTO (ObservationItemDto) so the
// upload is a privacy PROJECTION (drop local-only fields) rather than a
// name-mapper. The SQLite columns keep their own names; ObservationRepo maps
// between the two at the storage boundary.
export interface StoredObservation {
  platform: PlatformType;
  platform_post_id: string; // HMAC-SHA256 hex, exactly 64 chars (DTO: platform_post_id)
  platform_author_id: string; // HMAC-SHA256 hex, exactly 64 chars (DTO: platform_author_id)
  observed_at: string;
  obs_type: ObservationType;
  text_hash: string; // SHA-256 hex, exactly 64 chars
  text_length: number;
  text_excerpt: string | null; // First 280 chars of raw_text; raw_text discarded after extraction
  language: string | null;
  dp_epsilon: number; // DP budget actually spent on this observation's counters (DTO-required)
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  has_url: boolean;
  has_media: boolean;
  media_count: number;
  hashtags: string[];
  urls: string[]; // HMAC'd URLs (DTO: urls)
  cascade_depth: number;
  reply_to_id: string | null; // HMAC'd, or null (DTO: reply_to_id)
  repost_of_id: string | null; // HMAC'd, or null (DTO: repost_of_id)
  conversation_id: string | null;
  source_app: string | null;
  possibly_sensitive: boolean | null;
  media_keys: string[];
  // ── Local-only fields (NEVER uploaded — the upload projection drops these) ──
  media_urls: string[];
  account_creation_date: string | null;
  followers: number | null;
  following: number | null;
  location: string | null;
  bot_score: number | null;
  session_id: string;
}

export interface StoredAccount {
  author_id_hash: string; // HMAC-SHA256 hex, exactly 64 chars
  platform: PlatformType;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
  location: string | null;
}
