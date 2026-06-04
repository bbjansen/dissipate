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
