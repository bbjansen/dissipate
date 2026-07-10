/**
 * Observation repository — persists and retrieves `StoredObservation` rows
 * in the local SQLite database.
 *
 * All SQL is lifted to named constants at file top so the queries are easy
 * to audit without reading through imperative code.
 */

import type { StoredObservation } from './types';

// ---------------------------------------------------------------------------
// SQL constants
// ---------------------------------------------------------------------------

const SQL_UPSERT_OBSERVATION = `
  INSERT INTO observations
    (platform, post_id_hash, author_id_hash, observed_at, obs_type,
     text_hash, text_length, text_excerpt, language, dp_epsilon,
     likes, reposts, replies, quotes, views, bookmarks,
     has_url, has_media, media_count, hashtags_json, urls_hashed_json,
     cascade_depth, reply_to_id_hash, repost_of_id_hash, conversation_id,
     source_app, possibly_sensitive, media_keys_json, media_urls_json,
     account_creation_date, followers, following, location, bot_score, session_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(platform, post_id_hash) DO UPDATE SET
    bot_score = COALESCE(excluded.bot_score, observations.bot_score),
    location  = COALESCE(excluded.location, observations.location),
    followers = COALESCE(excluded.followers, observations.followers),
    following = COALESCE(excluded.following, observations.following),
    account_creation_date = COALESCE(excluded.account_creation_date, observations.account_creation_date),
    likes     = MAX(excluded.likes,     observations.likes),
    reposts   = MAX(excluded.reposts,   observations.reposts),
    replies   = MAX(excluded.replies,   observations.replies),
    quotes    = MAX(excluded.quotes,    observations.quotes),
    views     = MAX(excluded.views,     observations.views),
    bookmarks = MAX(excluded.bookmarks, observations.bookmarks)
`;

const SQL_FIND_BY_POST_HASH = 'SELECT * FROM observations WHERE platform = ? AND post_id_hash = ?';

const SQL_FIND_IN_WINDOW = `
  SELECT * FROM observations
  WHERE text_hash = ? AND observed_at >= ?
  ORDER BY observed_at DESC
`;

const SQL_UPDATE_BOT_SCORE = 'UPDATE observations SET bot_score = ? WHERE post_id_hash = ?';

// ---------------------------------------------------------------------------
// Row shape (internal; never exported)
// ---------------------------------------------------------------------------

interface RawRow {
  platform: string;
  post_id_hash: string;
  author_id_hash: string;
  observed_at: string;
  obs_type: string;
  text_hash: string;
  text_length: number;
  text_excerpt: string | null;
  language: string | null;
  dp_epsilon: number;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  has_url: number;
  has_media: number;
  media_count: number;
  hashtags_json: string;
  urls_hashed_json: string;
  cascade_depth: number;
  reply_to_id_hash: string | null;
  repost_of_id_hash: string | null;
  conversation_id: string | null;
  source_app: string | null;
  possibly_sensitive: number;
  media_keys_json: string;
  media_urls_json: string;
  account_creation_date: string | null;
  followers: number | null;
  following: number | null;
  location: string | null;
  bot_score: number | null;
  session_id: string;
}

function rowToObs(row: RawRow): StoredObservation {
  return {
    platform: row.platform as StoredObservation['platform'],
    platform_post_id: row.post_id_hash,
    platform_author_id: row.author_id_hash,
    observed_at: row.observed_at,
    obs_type: row.obs_type as StoredObservation['obs_type'],
    text_hash: row.text_hash,
    text_length: row.text_length,
    text_excerpt: row.text_excerpt,
    language: row.language,
    dp_epsilon: row.dp_epsilon,
    likes: row.likes,
    reposts: row.reposts,
    replies: row.replies,
    quotes: row.quotes,
    views: row.views,
    bookmarks: row.bookmarks,
    has_url: row.has_url === 1,
    has_media: row.has_media === 1,
    media_count: row.media_count,
    hashtags: JSON.parse(row.hashtags_json ?? '[]') as string[],
    urls: JSON.parse(row.urls_hashed_json ?? '[]') as string[],
    cascade_depth: row.cascade_depth,
    reply_to_id: row.reply_to_id_hash,
    repost_of_id: row.repost_of_id_hash,
    conversation_id: row.conversation_id,
    source_app: row.source_app,
    possibly_sensitive: row.possibly_sensitive === 1,
    media_keys: JSON.parse(row.media_keys_json ?? '[]') as string[],
    media_urls: JSON.parse(row.media_urls_json ?? '[]') as string[],
    account_creation_date: row.account_creation_date,
    followers: row.followers,
    following: row.following,
    location: row.location,
    bot_score: row.bot_score,
    session_id: row.session_id,
  };
}

// ---------------------------------------------------------------------------
// Driver interface (compatible with both LocalSQLiteStore and SqliteDriver)
// ---------------------------------------------------------------------------

interface Driver {
  run(sql: string, params?: unknown[]): Promise<void>;
  query<T extends object>(sql: string, params?: unknown[]): Promise<T[]>;
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export class ObservationRepo {
  constructor(private readonly driver: Driver) {}

  async upsert(obs: StoredObservation): Promise<void> {
    await this.driver.run(SQL_UPSERT_OBSERVATION, [
      obs.platform,
      obs.platform_post_id,
      obs.platform_author_id,
      obs.observed_at,
      obs.obs_type,
      obs.text_hash,
      obs.text_length,
      obs.text_excerpt,
      obs.language,
      obs.dp_epsilon,
      obs.likes,
      obs.reposts,
      obs.replies,
      obs.quotes,
      obs.views,
      obs.bookmarks,
      obs.has_url ? 1 : 0,
      obs.has_media ? 1 : 0,
      obs.media_count,
      JSON.stringify(obs.hashtags),
      JSON.stringify(obs.urls),
      obs.cascade_depth,
      obs.reply_to_id ?? null,
      obs.repost_of_id ?? null,
      obs.conversation_id ?? null,
      obs.source_app ?? null,
      obs.possibly_sensitive ? 1 : 0,
      JSON.stringify(obs.media_keys ?? []),
      JSON.stringify(obs.media_urls ?? []),
      obs.account_creation_date ?? null,
      obs.followers ?? null,
      obs.following ?? null,
      obs.location ?? null,
      obs.bot_score ?? null,
      obs.session_id,
    ]);
  }

  async findByPostHash(platform: string, postIdHash: string): Promise<StoredObservation[]> {
    const rows = await this.driver.query<RawRow>(SQL_FIND_BY_POST_HASH, [platform, postIdHash]);
    return rows.map(rowToObs);
  }

  /**
   * Returns observations whose text_hash matches AND were observed within
   * windowMs of now. Used for same-text co-action detection.
   */
  async findInWindow(textHash: string, windowMs: number): Promise<StoredObservation[]> {
    const cutoff = new Date(Date.now() - windowMs).toISOString();
    const rows = await this.driver.query<RawRow>(SQL_FIND_IN_WINDOW, [textHash, cutoff]);
    return rows.map(rowToObs);
  }

  async updateBotScore(postIdHash: string, botScore: number): Promise<void> {
    await this.driver.run(SQL_UPDATE_BOT_SCORE, [botScore, postIdHash]);
  }
}
