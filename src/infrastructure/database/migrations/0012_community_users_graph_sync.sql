ALTER TABLE community_users ADD COLUMN IF NOT EXISTS graph_last_synced_at TIMESTAMPTZ;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS graph_sync_error TEXT;
