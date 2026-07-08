import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reconciles the platform enum drift: the DB `platform_type` enum had
 * `other` but not `threads`, while the domain/dashboard/python enums had
 * `threads` but not `other`. All three code enums now carry the full 11-value
 * set; this adds the missing `threads` value to the DB enum so a
 * `platform='threads'` observation can persist.
 *
 * Runs inside the migration transaction (the data-source uses global mode
 * "all", which forbids per-migration overrides). On PG12+ `ALTER TYPE ...
 * ADD VALUE` is allowed in a transaction as long as the new value isn't
 * *used* in the same transaction — which it isn't here.
 */
export class AddThreadsPlatformEnum1780486994800 implements MigrationInterface {
  name = 'AddThreadsPlatformEnum1780486994800';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."platform_type" ADD VALUE IF NOT EXISTS 'threads'`
    );
  }

  public async down(): Promise<void> {
    // Postgres does not support removing a value from an enum type; no-op.
  }
}
