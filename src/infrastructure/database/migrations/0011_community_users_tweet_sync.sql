ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_sync_cursor TEXT;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_backfill_cursor TEXT;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_backfill_complete BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_last_synced_at TIMESTAMPTZ;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_sync_error TEXT;
