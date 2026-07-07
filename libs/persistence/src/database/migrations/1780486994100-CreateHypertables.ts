import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Promotes `observations` and `events_log` to TimescaleDB hypertables. The
 * entities already declare composite primary keys including the partition
 * key — TimescaleDB requires every unique constraint to include the
 * partition column.
 *
 * `migration:generate` doesn't see hypertable metadata (it lives in the
 * `_timescaledb_catalog` namespace), so this DDL never triggers a spurious
 * DROP on subsequent regenerations.
 */
export class CreateHypertables1780486994100 implements MigrationInterface {
  name = 'CreateHypertables1780486994100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SELECT create_hypertable(
        'observations', 'observed_at',
        chunk_time_interval => INTERVAL '7 days',
        if_not_exists => TRUE
      )
    `);
    await queryRunner.query(`
      SELECT create_hypertable(
        'events_log', 'received_at',
        chunk_time_interval => INTERVAL '1 day',
        if_not_exists => TRUE
      )
    `);

    await queryRunner.query(`
      SELECT add_retention_policy('observations', INTERVAL '12 months', if_not_exists => TRUE)
    `);
    await queryRunner.query(`
      SELECT add_retention_policy('events_log', INTERVAL '12 months', if_not_exists => TRUE)
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Removing a hypertable rewrites all chunks back into a regular table —
    // destructive and slow. Leave the hypertable in place on rollback; the
    // baseline migration's DROP TABLE handles teardown if you need it.
  }
}
