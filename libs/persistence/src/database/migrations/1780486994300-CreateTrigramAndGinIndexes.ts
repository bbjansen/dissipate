import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * pg_trgm (text similarity) + GIN array indexes. Same reason as the HNSW
 * migration: TypeORM @Index can't pick the access method
 * (`USING gin`) or the operator class (`gin_trgm_ops`), so these live in a
 * hand-written migration that `migration:generate` won't try to diff.
 *
 * The pg_trgm similarity threshold is also tightened from the default 0.3
 * (too permissive for our corpus) to 0.4.
 */
export class CreateTrigramAndGinIndexes1780486994300 implements MigrationInterface {
  name = 'CreateTrigramAndGinIndexes1780486994300';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SELECT set_limit(0.4)`);

    // Partial GIN trigram on text_excerpt — only on long-ish content so the
    // index doesn't bloat with one-word posts that wouldn't match anyway.
    await queryRunner.query(`
      CREATE INDEX idx_observations_text_excerpt_trgm
        ON observations USING gin (text_excerpt gin_trgm_ops)
        WHERE text_excerpt IS NOT NULL AND length(text_excerpt) > 30
    `);

    // GIN indexes on the array columns the dashboard/Layer-2 queries scan.
    await queryRunner.query(`
      CREATE INDEX idx_observations_hashtags_gin
        ON observations USING gin (hashtags)
    `);
    await queryRunner.query(`
      CREATE INDEX idx_observations_urls_gin
        ON observations USING gin (urls)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_observations_urls_gin`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_observations_hashtags_gin`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_observations_text_excerpt_trgm`);
  }
}
