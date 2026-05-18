-- Dashboard tables: alerts, account_score_snapshots, materialized views

CREATE TABLE IF NOT EXISTS alerts (
  alert_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            TEXT NOT NULL,
  severity        TEXT NOT NULL,
  title           TEXT NOT NULL,
  body            TEXT,
  account_id      TEXT,
  campaign_id     UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by UUID,
  dismissed_at    TIMESTAMPTZ,
  dismissed_by    UUID
);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts (severity, created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_type ON alerts (type, created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts (created_at);

CREATE TABLE IF NOT EXISTS account_score_snapshots (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform_author_id  TEXT NOT NULL,
  automation_score    REAL NOT NULL,
  coordination_score  REAL NOT NULL,
  computed_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_score_snapshots_author
  ON account_score_snapshots (platform_author_id, computed_at DESC);

-- Materialized view: observation throughput per hour (last 24h)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_throughput_hourly AS
SELECT date_trunc('hour', created_at) AS bucket,
       COUNT(*) AS obs_count
FROM observations
WHERE created_at > now() - INTERVAL '24 hours'
GROUP BY 1 ORDER BY 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_throughput_bucket ON mv_throughput_hourly (bucket);

-- Materialized view: automation score distribution
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_score_distribution AS
SELECT width_bucket(automation_score, 0, 1, 10) AS bucket,
       COUNT(*) AS count
FROM accounts
WHERE automation_score IS NOT NULL
GROUP BY 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_score_dist_bucket ON mv_score_distribution (bucket);
