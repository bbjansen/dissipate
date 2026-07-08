-- 1. Extend cd_observations view with text_excerpt and hashtags
CREATE OR REPLACE VIEW cd_observations AS
SELECT
    observation_id AS id,
    platform_author_id,
    text_hash,
    text_excerpt,
    observed_at,
    platform::text AS platform,
    1.0::float AS trust_weight,
    urls,
    hashtags,
    reply_to_id,
    deleted_at
FROM observations;

-- 2. Ensure GIN trigram index exists on text_excerpt (idempotent)
CREATE INDEX IF NOT EXISTS idx_obs_text_trgm
    ON observations USING gin (text_excerpt gin_trgm_ops);

-- 3. Pure-SQL array Jaccard similarity function
CREATE OR REPLACE FUNCTION array_jaccard(a text[], b text[])
RETURNS float
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT CASE
        WHEN array_length(union_arr, 1) IS NULL OR array_length(union_arr, 1) = 0 THEN 0.0
        ELSE array_length(inter_arr, 1)::float / array_length(union_arr, 1)::float
    END
    FROM (
        SELECT
            ARRAY(SELECT unnest(a) INTERSECT SELECT unnest(b)) AS inter_arr,
            ARRAY(SELECT unnest(a) UNION SELECT unnest(b)) AS union_arr
    ) t
$$;

-- 4. Add primary_hashtags and primary_urls to cd_campaigns for Jaccard merge
ALTER TABLE cd_campaigns ADD COLUMN IF NOT EXISTS primary_hashtags TEXT[] DEFAULT '{}';
ALTER TABLE cd_campaigns ADD COLUMN IF NOT EXISTS primary_urls TEXT[] DEFAULT '{}';

-- 5. Runtime configuration table
CREATE TABLE IF NOT EXISTS cd_config (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO cd_config (key, value) VALUES
    ('similarity.text_detection_threshold', '0.6'),
    ('similarity.hashtag_variant_threshold', '0.8'),
    ('similarity.hashtag_jaccard_merge', '0.5'),
    ('similarity.url_jaccard_merge', '0.5'),
    ('similarity.narrative_link_threshold', '0.5'),
    ('similarity.min_text_length', '30'),
    ('similarity.paraphrase_window_hours', '1'),
    ('similarity.hashtag_window_hours', '1'),
    ('similarity.min_authors', '3')
ON CONFLICT (key) DO NOTHING;

-- 6. Add new edge types (idempotent — IF NOT EXISTS)
ALTER TYPE edge_type ADD VALUE IF NOT EXISTS 'co_text_paraphrase';
ALTER TYPE edge_type ADD VALUE IF NOT EXISTS 'co_hashtag_variant';
