
CREATE TABLE accounts (
  author_id_hash     TEXT PRIMARY KEY,
  platform           TEXT NOT NULL,
  first_seen_at      TEXT NOT NULL,
  last_seen_at       TEXT NOT NULL,
  obs_count          INTEGER NOT NULL DEFAULT 0,
  followers          INTEGER,
  following          INTEGER,
  location           TEXT,
  automation_score   REAL,
  coordination_score REAL
) STRICT;

CREATE TABLE observations (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  platform              TEXT NOT NULL,
  post_id_hash          TEXT NOT NULL,
  author_id_hash        TEXT NOT NULL REFERENCES accounts(author_id_hash),
  observed_at           TEXT NOT NULL,
  obs_type              TEXT NOT NULL,
  text_hash             TEXT NOT NULL,
  text_length           INTEGER NOT NULL,
  text_excerpt          TEXT,
  language              TEXT,
  dp_epsilon            REAL NOT NULL DEFAULT 1.0,
  likes                 INTEGER NOT NULL DEFAULT 0,
  reposts               INTEGER NOT NULL DEFAULT 0,
  replies               INTEGER NOT NULL DEFAULT 0,
  quotes                INTEGER NOT NULL DEFAULT 0,
  views                 INTEGER NOT NULL DEFAULT 0,
  bookmarks             INTEGER NOT NULL DEFAULT 0,
  has_url               INTEGER NOT NULL DEFAULT 0,
  has_media             INTEGER NOT NULL DEFAULT 0,
  media_count           INTEGER NOT NULL DEFAULT 0,
  hashtags_json         TEXT NOT NULL DEFAULT '[]',
  urls_hashed_json      TEXT NOT NULL DEFAULT '[]',
  cascade_depth         INTEGER NOT NULL DEFAULT 0,
  reply_to_id_hash      TEXT,
  repost_of_id_hash     TEXT,
  conversation_id       TEXT,
  source_app            TEXT,
  possibly_sensitive    INTEGER NOT NULL DEFAULT 0,
  media_keys_json       TEXT NOT NULL DEFAULT '[]',
  media_urls_json       TEXT NOT NULL DEFAULT '[]',
  account_creation_date TEXT,
  followers             INTEGER,
  following             INTEGER,
  location              TEXT,
  bot_score             REAL,
  session_id            TEXT NOT NULL,
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE UNIQUE INDEX idx_observations_post_hash
  ON observations(platform, post_id_hash);

CREATE INDEX idx_observations_author_time
  ON observations(author_id_hash, observed_at);

CREATE INDEX idx_observations_text_hash
  ON observations(text_hash, observed_at);

CREATE TABLE debug_identity_map (
  hash       TEXT PRIMARY KEY,
  raw_value  TEXT NOT NULL,
  field_type TEXT NOT NULL,
  platform   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
