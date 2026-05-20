-- Enable compression on observations (14-day policy)
ALTER TABLE observations SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'platform',
    timescaledb.compress_orderby = 'observed_at DESC'
);
SELECT add_compression_policy('observations', INTERVAL '14 days');

-- Continuous aggregate: campaign activity hourly
CREATE MATERIALIZED VIEW IF NOT EXISTS campaign_activity_hourly
WITH (timescaledb.continuous) AS
SELECT co.campaign_id,
       time_bucket('1 hour', o.observed_at) AS bucket,
       COUNT(*) AS observation_count,
       COUNT(DISTINCT o.platform_author_id) AS unique_authors
FROM campaign_observations co
JOIN observations o USING (observation_id)
WHERE o.deleted_at IS NULL
GROUP BY co.campaign_id, time_bucket('1 hour', o.observed_at)
WITH NO DATA;

SELECT add_continuous_aggregate_policy('campaign_activity_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');

-- Continuous aggregate: platform activity hourly
CREATE MATERIALIZED VIEW IF NOT EXISTS platform_activity_hourly
WITH (timescaledb.continuous) AS
SELECT platform,
       time_bucket('1 hour', observed_at) AS bucket,
       COUNT(*) AS observation_count,
       COUNT(DISTINCT platform_author_id) AS unique_authors,
       AVG(text_length)::int AS avg_text_length
FROM observations
WHERE deleted_at IS NULL
GROUP BY platform, time_bucket('1 hour', observed_at)
WITH NO DATA;

SELECT add_continuous_aggregate_policy('platform_activity_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');

-- Continuous aggregate: entity mention trends
CREATE MATERIALIZED VIEW IF NOT EXISTS entity_mention_hourly
WITH (timescaledb.continuous) AS
SELECT em.entity_id,
       time_bucket('1 hour', o.observed_at) AS bucket,
       COUNT(*) AS mention_count,
       COUNT(DISTINCT o.platform_author_id) AS unique_mentioners
FROM entity_mentions em
JOIN observations o USING (observation_id)
WHERE o.deleted_at IS NULL
GROUP BY em.entity_id, time_bucket('1 hour', o.observed_at)
WITH NO DATA;

SELECT add_continuous_aggregate_policy('entity_mention_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');
