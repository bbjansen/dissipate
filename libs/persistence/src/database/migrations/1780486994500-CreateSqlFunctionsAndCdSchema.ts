/* eslint-disable max-lines -- TypeORM migration with embedded SQL; data-only file, the service-LOC rule does not apply. */
import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Campaign-detection schema + the SQL functions the workers call.
 *
 *   - `cd_observations` is a stable VIEW that exposes the production
 *     `observations` hypertable in the shape the Python detection engine
 *     expects (older naming convention preserved for compatibility).
 *   - `cd_campaigns` is the staging table where Layer-2 builds candidate
 *     campaigns before promoting them to the production `campaigns` table
 *     via the `sync_detected_campaign` trigger.
 *   - `refresh_text_similarity_edges()` and
 *     `refresh_embedding_similarity_edges(threshold, days, max_edges)` are
 *     called every minute by `campaign-detection`'s Layer-2 cycle.
 *
 * None of this DDL is visible to `migration:generate` (functions, triggers,
 * views with `synchronize: false`-equivalent semantics live outside the
 * entity diff), so it won't be touched by future regenerations.
 */
export class CreateSqlFunctionsAndCdSchema1780486994500 implements MigrationInterface {
  name = 'CreateSqlFunctionsAndCdSchema1780486994500';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── cd_observations VIEW (alias of the production hypertable) ───────
    await queryRunner.query(`
      CREATE OR REPLACE VIEW cd_observations AS
      SELECT
        observation_id      AS id,
        platform_author_id,
        text_hash,
        text_excerpt,
        observed_at,
        platform::text      AS platform,
        1.0::float          AS trust_weight,
        urls,
        hashtags,
        reply_to_id,
        deleted_at
      FROM observations
    `);

    // ── cd_campaigns staging table ─────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE cd_campaigns (
        id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug                   TEXT NOT NULL UNIQUE,
        state                  TEXT NOT NULL DEFAULT 'candidate',
        member_account_ids     TEXT[] DEFAULT '{}',
        member_count           INT NOT NULL DEFAULT 0,
        confidence_score       NUMERIC(5,4) NOT NULL DEFAULT 0,
        layer1_score           NUMERIC(5,4),
        layer2_score           NUMERIC(5,4),
        layer3_score           NUMERIC(5,4),
        confidence_structural  NUMERIC(5,4),
        confidence_temporal    NUMERIC(5,4),
        confidence_content     NUMERIC(5,4),
        confidence_behavioral  NUMERIC(5,4),
        coordination_types     TEXT[] DEFAULT '{}',
        platforms              TEXT[] DEFAULT '{}',
        signal_flags           JSONB DEFAULT '[]',
        detection_model_version TEXT NOT NULL DEFAULT 'unknown',
        analyst_id             TEXT,
        weighted_vote_result   NUMERIC(5,4),
        panel_diversity_score  NUMERIC(5,4),
        first_seen             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        state_changed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`CREATE INDEX idx_cd_campaigns_state ON cd_campaigns (state)`);
    await queryRunner.query(
      `CREATE INDEX idx_cd_campaigns_confidence ON cd_campaigns (confidence_score)`
    );

    // ── sync_detected_campaign trigger function ─────────────────────────
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION sync_detected_campaign() RETURNS trigger AS $$
      DECLARE
          _platforms     platform_type[];
          _coord_types   edge_type[];
          _obs_count     int;
          _edge_count    int;
          _name          text;
          _first_at      timestamptz;
          _last_at       timestamptz;
      BEGIN
          IF NEW.state = 'detected' AND (OLD.state IS NULL OR OLD.state = 'candidate') THEN
              SELECT
                  COALESCE(ARRAY(SELECT DISTINCT a.platform FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), '{}'),
                  COALESCE((SELECT sum(a.observation_count) FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), 0),
                  COALESCE((SELECT count(*) FROM edges e
                      WHERE e.source_platform_author_id = ANY(NEW.member_account_ids)
                        AND e.target_platform_author_id = ANY(NEW.member_account_ids)), 0),
                  COALESCE((SELECT ARRAY(SELECT DISTINCT e.edge_type FROM edges e
                      WHERE e.source_platform_author_id = ANY(NEW.member_account_ids)
                        AND e.target_platform_author_id = ANY(NEW.member_account_ids))), '{}'),
                  COALESCE((SELECT min(a.first_seen_at) FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), NEW.first_seen),
                  COALESCE((SELECT max(a.last_seen_at) FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), NEW.last_seen)
              INTO _platforms, _obs_count, _edge_count, _coord_types, _first_at, _last_at;

              _name := 'CIB-' || upper(left(NEW.slug, 8)) || ' (' || NEW.member_count || ' accounts)';

              INSERT INTO campaigns (
                  campaign_id, slug, name, status,
                  first_activity_at, last_activity_at,
                  account_count, observation_count, edge_count,
                  platform_count, platforms, coordination_types,
                  coordination_score,
                  confidence_structural, confidence_temporal,
                  confidence_content, confidence_behavioral,
                  signal_flags,
                  detected_by
              ) VALUES (
                  NEW.id, NEW.slug, _name, 'detected',
                  _first_at, _last_at,
                  NEW.member_count, _obs_count, _edge_count,
                  array_length(_platforms, 1), _platforms, _coord_types,
                  NEW.confidence_score,
                  COALESCE(NEW.confidence_structural, NEW.layer2_score),
                  NEW.confidence_temporal,
                  NEW.confidence_content,
                  NEW.confidence_behavioral,
                  COALESCE(NEW.signal_flags, '[]'::jsonb),
                  'campaign-detection'
              )
              ON CONFLICT (campaign_id) DO UPDATE SET
                  name = EXCLUDED.name,
                  status = 'detected',
                  account_count = EXCLUDED.account_count,
                  observation_count = EXCLUDED.observation_count,
                  edge_count = EXCLUDED.edge_count,
                  platforms = EXCLUDED.platforms,
                  platform_count = EXCLUDED.platform_count,
                  coordination_types = EXCLUDED.coordination_types,
                  coordination_score = EXCLUDED.coordination_score,
                  confidence_structural = EXCLUDED.confidence_structural,
                  confidence_temporal = EXCLUDED.confidence_temporal,
                  confidence_content = EXCLUDED.confidence_content,
                  confidence_behavioral = EXCLUDED.confidence_behavioral,
                  signal_flags = EXCLUDED.signal_flags,
                  updated_at = NOW();

              INSERT INTO campaign_observations (campaign_id, observation_id)
              SELECT NEW.id, o.observation_id
              FROM observations o
              WHERE o.platform_author_id = ANY(NEW.member_account_ids)
                AND o.deleted_at IS NULL
              ON CONFLICT (campaign_id, observation_id) DO NOTHING;
          END IF;
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_sync_detected_campaign
        AFTER INSERT OR UPDATE OF state ON cd_campaigns
        FOR EACH ROW
        EXECUTE FUNCTION sync_detected_campaign()
    `);

    // ── Text-similarity refresh function ────────────────────────────────
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION refresh_text_similarity_edges() RETURNS void AS $$
      BEGIN
        REFRESH MATERIALIZED VIEW CONCURRENTLY mv_text_similarity;

        INSERT INTO edges (
          source_platform_author_id, target_platform_author_id,
          platform, edge_type, weight,
          window_start, window_end
        )
        SELECT
          author_a, author_b,
          platform,
          'co_posts_text'::edge_type,
          sim_score,
          LEAST(observed_a, observed_b),
          GREATEST(observed_a, observed_b)
        FROM mv_text_similarity
        WHERE sim_score >= 0.5
        ON CONFLICT DO NOTHING;
      END;
      $$ LANGUAGE plpgsql
    `);

    // ── Embedding-similarity refresh function (campaign-detection L2) ──
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION refresh_embedding_similarity_edges(
        similarity_threshold float DEFAULT 0.85,
        lookback_days int DEFAULT 7,
        max_edges int DEFAULT 5000
      ) RETURNS int AS $$
      DECLARE
        new_edges int;
      BEGIN
        INSERT INTO edges (
          source_platform_author_id, target_platform_author_id,
          platform, edge_type, weight,
          window_start, window_end
        )
        SELECT
          a.platform_author_id,
          b.platform_author_id,
          a.platform,
          'co_posts_text'::edge_type,
          (1.0 - (a.embedding <=> b.embedding))::real AS sim_score,
          LEAST(a.observed_at, b.observed_at),
          GREATEST(a.observed_at, b.observed_at)
        FROM observations a
        JOIN observations b
          ON a.observation_id < b.observation_id
          AND a.platform_author_id != b.platform_author_id
          AND a.embedding IS NOT NULL
          AND b.embedding IS NOT NULL
          AND (1.0 - (a.embedding <=> b.embedding)) >= similarity_threshold
        WHERE a.observed_at > NOW() - make_interval(days => lookback_days)
          AND b.observed_at > NOW() - make_interval(days => lookback_days)
          AND a.deleted_at IS NULL
          AND b.deleted_at IS NULL
        LIMIT max_edges
        ON CONFLICT DO NOTHING;

        GET DIAGNOSTICS new_edges = ROW_COUNT;
        RETURN new_edges;
      END;
      $$ LANGUAGE plpgsql
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS refresh_embedding_similarity_edges(float, int, int)`
    );
    await queryRunner.query(`DROP FUNCTION IF EXISTS refresh_text_similarity_edges()`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_sync_detected_campaign ON cd_campaigns`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS sync_detected_campaign()`);
    await queryRunner.query(`DROP TABLE IF EXISTS cd_campaigns`);
    await queryRunner.query(`DROP VIEW IF EXISTS cd_observations`);
  }
}
