-- src/infrastructure/database/migrations/0003_retention_policies.sql
-- TimescaleDB retention policies (ADR-014).
-- These are idempotent: if_not_exists => TRUE prevents errors on re-run.
--
-- observations: 12-month retention.
-- Legal basis: Art. 6(1)(f) legitimate interest — 12-month lookback for
-- annual election cycle influence operation detection.
SELECT add_retention_policy(
  'observations',
  INTERVAL '12 months',
  if_not_exists => TRUE
);

-- events_log metadata: 12-month retention.
-- raw_payload is NULLed after 72h by the scheduled job in Task 14 (0008_raw_payload_nulling.sql).
-- The event metadata rows themselves are retained for audit purposes for 12 months.
SELECT add_retention_policy(
  'events_log',
  INTERVAL '12 months',
  if_not_exists => TRUE
);
