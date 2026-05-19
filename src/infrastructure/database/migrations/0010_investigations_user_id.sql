ALTER TABLE investigations ADD COLUMN IF NOT EXISTS user_id UUID;
CREATE INDEX IF NOT EXISTS idx_investigations_user_id ON investigations(user_id);
