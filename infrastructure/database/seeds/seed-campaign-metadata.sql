-- Seed campaign metadata from linked observations.
-- Populates primary_hashtags and primary_urls on campaigns by aggregating
-- from campaign_observations -> observations.
--
-- Safe to run multiple times (idempotent UPDATE).

BEGIN;

-- Populate primary_hashtags from campaign observations
UPDATE campaigns c SET primary_hashtags = sub.tags
FROM (
  SELECT co.campaign_id, array_agg(DISTINCT tag ORDER BY tag) AS tags
  FROM campaign_observations co
  JOIN observations o ON co.observation_id = o.observation_id
  CROSS JOIN LATERAL unnest(o.hashtags) AS tag
  WHERE o.hashtags IS NOT NULL AND array_length(o.hashtags, 1) > 0
  GROUP BY co.campaign_id
) sub
WHERE c.campaign_id = sub.campaign_id;

-- Populate primary_urls from campaign observations
UPDATE campaigns c SET primary_urls = sub.urls
FROM (
  SELECT co.campaign_id, array_agg(DISTINCT u ORDER BY u) AS urls
  FROM campaign_observations co
  JOIN observations o ON co.observation_id = o.observation_id
  CROSS JOIN LATERAL unnest(o.urls) AS u
  WHERE o.urls IS NOT NULL AND array_length(o.urls, 1) > 0
  GROUP BY co.campaign_id
) sub
WHERE c.campaign_id = sub.campaign_id;

-- Mark campaigns as updated
UPDATE campaigns SET updated_at = now()
WHERE primary_hashtags IS NOT NULL OR primary_urls IS NOT NULL;

COMMIT;
