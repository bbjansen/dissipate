import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The cognitive worker computes a per-observation enrichment confidence (call
 * success + defaulted-field ratio) and a low-confidence flag, but they only
 * ever went to logs + the Redis cache TTL — so downstream consumers couldn't
 * distinguish a confident classification from a coerced default. Persist both
 * on the observation so the dashboard + campaign-detection can filter unreliable
 * rows.
 */
export class ObservationEnrichmentConfidence1780487500000 implements MigrationInterface {
  name = 'ObservationEnrichmentConfidence1780487500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "observations"
        ADD COLUMN IF NOT EXISTS "enrichment_confidence" real,
        ADD COLUMN IF NOT EXISTS "enrichment_low_confidence" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "observations"
        DROP COLUMN IF EXISTS "enrichment_confidence",
        DROP COLUMN IF EXISTS "enrichment_low_confidence"
    `);
  }
}
