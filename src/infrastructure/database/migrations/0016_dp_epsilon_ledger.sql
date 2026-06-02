-- 0016_dp_epsilon_ledger.sql
-- Per-collector, per-day differential privacy epsilon budget ledger.
-- Audit Finding #7: enforce composition bound (sum_i epsilon_i <= cap) per
-- ADR-006 / NIST SP 800-226. Ingestion atomically increments the daily total
-- and rejects (HTTP 429) when accepting the new epsilon would exceed the cap.

CREATE TABLE IF NOT EXISTS "dp_epsilon_ledger" (
    "collector_id"   uuid                                NOT NULL,
    "day"            date                                NOT NULL,
    "epsilon_spent"  numeric(14, 6)                      NOT NULL DEFAULT 0,
    -- Effective cap captured at first insert for this day. NULL means "use
    -- global default DP_EPSILON_DAILY_CAP". Historical rows preserve the cap
    -- in force at the time the budget was opened.
    "epsilon_cap"    numeric(14, 6),
    "created_at"     timestamp with time zone            NOT NULL DEFAULT now(),
    "updated_at"     timestamp with time zone            NOT NULL DEFAULT now(),
    CONSTRAINT "dp_epsilon_ledger_pk" PRIMARY KEY ("collector_id", "day"),
    CONSTRAINT "dp_epsilon_ledger_spent_nonneg" CHECK ("epsilon_spent" >= 0)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_dp_ledger_day" ON "dp_epsilon_ledger" USING btree ("day");
--> statement-breakpoint

-- Per-collector override of the global cap. NULL = use global default.
ALTER TABLE "collectors" ADD COLUMN IF NOT EXISTS "dp_epsilon_daily_cap" numeric(14, 6);
--> statement-breakpoint

-- HMAC-with-pepper lookup hash for collector API keys (Finding #12).
-- Coexists with the legacy `api_key_hash` SHA-256 column during the rotation
-- window. New rows populate `api_key_lookup_hash`; the resolver checks both
-- columns and prefers the peppered hash. Once all keys are rotated the legacy
-- column can be dropped in a follow-up migration.
ALTER TABLE "collectors" ADD COLUMN IF NOT EXISTS "api_key_lookup_hash" text;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_collectors_api_key_lookup_hash"
    ON "collectors" ("api_key_lookup_hash")
    WHERE "api_key_lookup_hash" IS NOT NULL;
