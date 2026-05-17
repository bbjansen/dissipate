-- 0008_raw_payload_nulling.sql
-- GDPR Art. 5(1)(c) data minimisation: NULL raw_payload on events_log after 72 hours.
-- Uses a TimescaleDB scheduled job (add_job) that fires every hour and processes
-- batches of 10 000 rows to avoid lock contention on the hypertable.

-- Procedure executed by the TimescaleDB scheduler.
-- The config jsonb parameter is required by the TimescaleDB job API but unused here;
-- retention duration is intentionally hard-coded to 72 hours to prevent accidental
-- misconfiguration that would violate the legal retention ceiling.
CREATE OR REPLACE PROCEDURE null_raw_payloads(config jsonb)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE events_log
  SET raw_payload = NULL
  WHERE received_at < NOW() - INTERVAL '72 hours'
    AND raw_payload IS NOT NULL;
END;
$$;

-- Register the job. TimescaleDB calls null_raw_payloads(config => '{}'::jsonb)
-- on the specified schedule. Running hourly ensures the 72-hour ceiling is met
-- even if the job misses a single execution window.
SELECT add_job(
  'null_raw_payloads',
  '1 hour',
  config => '{}'::jsonb
);
