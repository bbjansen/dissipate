/**
 * account-local.ts — mappers from the extension's local SQLite rows (returned
 * by the getAccount(s)/getAccountObservations RPC methods) into the dashboard's
 * Account/Observation shapes. Kept separate from the hooks so use-accounts.ts
 * stays focused on data-source wiring.
 */
import { truncateHash, type Account, type Observation } from '../account.types';

export interface LocalAccountRow {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

export interface LocalAccountsResponse {
  items: LocalAccountRow[];
  total: number;
}

export function localRowToAccount(r: LocalAccountRow): Account {
  return {
    id: r.author_id_hash,
    platform_author_id: r.author_id_hash,
    platform: r.platform,
    pseudonym: truncateHash(r.author_id_hash),
    observation_count: r.obs_count,
    first_seen_at: r.first_seen_at,
    last_seen_at: r.last_seen_at,
    followers: r.followers,
    following: r.following,
    source: 'local',
  };
}

export interface LocalObservationRow {
  id: number;
  observed_at: string;
  obs_type: string;
  text_excerpt: string;
  likes: number;
  reposts: number;
  replies: number;
  views: number;
  hashtags_json: string;
}

export function localObsToObservation(r: LocalObservationRow): Observation {
  let hashtags: string[] = [];
  try {
    const parsed = JSON.parse(r.hashtags_json || '[]');
    if (Array.isArray(parsed)) hashtags = parsed.map(String);
  } catch {
    hashtags = [];
  }
  return {
    observation_id: String(r.id),
    observed_at: r.observed_at,
    obs_type: r.obs_type,
    text_excerpt: r.text_excerpt,
    likes: r.likes,
    reposts: r.reposts,
    replies: r.replies,
    views: r.views,
    hashtags,
  };
}
