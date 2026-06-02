-- 0017_accounts_temporal_features.sql
-- Backfill the accounts table with the temporal-features and cascade
-- propagation columns that were added to the runtime Drizzle schema
-- (infrastructure/database/schema/accounts.schema.ts) in commits 3ef9dfd
-- ("persist entropy and add cascade propagation analysis") and 16d7d31
-- ("ensure all recently-added columns exist in Drizzle schema definitions")
-- but never reached a migration.
--
-- These columns are written by the temporal-features worker
-- (services/temporal-features/src/temporal_features/worker.py) via the
-- UPDATE_ACCOUNT_TEMPORAL query and selected by AccountsRepository.findAll
-- when Drizzle materialises the full column list.
--
-- Without this migration, every SELECT from accounts fails with:
--   ERROR: column "entropy" does not exist
-- and every UPDATE from the temporal worker fails the same way for the
-- remaining columns.

ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "entropy" real;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "cascade_depth_avg" real;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "cascade_speed_avg" real;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "freshness_score" real;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "overlap_score" real;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "last_active_at" timestamp with time zone;
