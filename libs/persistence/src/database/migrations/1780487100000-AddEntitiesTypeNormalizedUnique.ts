import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The cognitive worker upserts extracted entities with
 * `INSERT ... ON CONFLICT (entity_type, normalized) DO UPDATE`, but the
 * `entities` table only had a PK on `entity_id` and non-unique indexes on
 * `entity_type` / `normalized`. With no unique constraint matching the
 * ON CONFLICT target, every entity insert raised
 * "no unique or exclusion constraint matching the ON CONFLICT specification",
 * so extracted entities never persisted and the entities/entity_mentions
 * tables stayed empty (dashboard "entity research" panels were blank).
 *
 * This adds the composite unique index the upsert requires. The pair is the
 * natural identity of an entity (a normalized name within its type), so
 * uniqueness is correct as well as required.
 */
export class AddEntitiesTypeNormalizedUnique1780487100000 implements MigrationInterface {
  name = 'AddEntitiesTypeNormalizedUnique1780487100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_entities_type_normalized"
       ON "entities" ("entity_type", "normalized")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_entities_type_normalized"`);
  }
}
