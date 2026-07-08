import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Materialized views polled every minute by `MaterializedViewRefresher`.
 * Each view has a unique index so `REFRESH MATERIALIZED VIEW CONCURRENTLY`
 * can run without locking readers.
 *
 * Materialized views could in theory be modeled with @ViewEntity, but
 * `synchronize: false` on @ViewEntity is the documented escape hatch and
 * adds complexity for no win — hand-written migrations are clearer here.
 */
export class CreateMaterializedViews1780486994400 implements MigrationInterface {
  name = 'CreateMaterializedViews1780486994400';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE MATERIALIZED VIEW mv_throughput_hourly AS
      SELECT date_trunc('hour', created_at) AS bucket,
             COUNT(*) AS obs_count
      FROM observations
      WHERE created_at > now() - INTERVAL '24 hours'
      GROUP BY 1
      ORDER BY 1
      WITH NO DATA
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_mv_throughput_bucket ON mv_throughput_hourly (bucket)`
    );

    await queryRunner.query(`
      CREATE MATERIALIZED VIEW mv_score_distribution AS
      SELECT width_bucket(automation_score, 0, 1, 10) AS bucket,
             COUNT(*) AS count
      FROM accounts
      WHERE automation_score IS NOT NULL
      GROUP BY 1
      WITH NO DATA
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_mv_score_dist_bucket ON mv_score_distribution (bucket)`
    );

    await queryRunner.query(`
      CREATE MATERIALIZED VIEW mv_llm_daily_costs AS
      SELECT
          date_trunc('day', created_at)        AS day,
          service,
          provider,
          model,
          tier,
          COUNT(*)                             AS call_count,
          SUM(input_tokens)                    AS total_input_tokens,
          SUM(output_tokens)                   AS total_output_tokens,
          SUM(real_cost_usd)                   AS total_real_cost,
          SUM(imputed_cost_usd)                AS total_imputed_cost,
          AVG(latency_ms)::INTEGER             AS avg_latency_ms,
          COUNT(*) FILTER (WHERE NOT success)  AS error_count,
          COUNT(*) FILTER (WHERE cache_hit)    AS cache_hits
      FROM llm_calls
      GROUP BY day, service, provider, model, tier
      WITH NO DATA
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_mv_llm_daily_key ON mv_llm_daily_costs (day, service, provider, model, tier)`
    );

    await queryRunner.query(`
      CREATE MATERIALIZED VIEW mv_text_similarity AS
      SELECT
        a.observation_id     AS obs_a,
        b.observation_id     AS obs_b,
        a.platform_author_id AS author_a,
        b.platform_author_id AS author_b,
        a.platform           AS platform,
        similarity(a.text_excerpt, b.text_excerpt) AS sim_score,
        a.observed_at        AS observed_a,
        b.observed_at        AS observed_b
      FROM observations a
      JOIN observations b
        ON a.observation_id < b.observation_id
        AND a.platform_author_id != b.platform_author_id
        AND a.text_excerpt % b.text_excerpt
      WHERE a.text_excerpt IS NOT NULL
        AND b.text_excerpt IS NOT NULL
        AND length(a.text_excerpt) > 30
        AND length(b.text_excerpt) > 30
        AND a.observed_at > NOW() - INTERVAL '7 days'
        AND b.observed_at > NOW() - INTERVAL '7 days'
      WITH NO DATA
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_mv_text_sim_pair ON mv_text_similarity (obs_a, obs_b)`
    );
    await queryRunner.query(
      `CREATE INDEX idx_mv_text_sim_score ON mv_text_similarity (sim_score DESC)`
    );
    await queryRunner.query(
      `CREATE INDEX idx_mv_text_sim_author_a ON mv_text_similarity (author_a)`
    );
    await queryRunner.query(
      `CREATE INDEX idx_mv_text_sim_author_b ON mv_text_similarity (author_b)`
    );

    // Populate once so the first CONCURRENT refresh from the cron succeeds.
    await queryRunner.query(`REFRESH MATERIALIZED VIEW mv_throughput_hourly`);
    await queryRunner.query(`REFRESH MATERIALIZED VIEW mv_score_distribution`);
    await queryRunner.query(`REFRESH MATERIALIZED VIEW mv_llm_daily_costs`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP MATERIALIZED VIEW IF EXISTS mv_text_similarity`);
    await queryRunner.query(`DROP MATERIALIZED VIEW IF EXISTS mv_llm_daily_costs`);
    await queryRunner.query(`DROP MATERIALIZED VIEW IF EXISTS mv_score_distribution`);
    await queryRunner.query(`DROP MATERIALIZED VIEW IF EXISTS mv_throughput_hourly`);
  }
}
