import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * graph-features already computes the distinct number of ACCOUNTS that mention
 * each entity (`unique_accounts`), but the UPDATE discarded it — so the only
 * salience signal available was raw `mention_count`, which rewards a single
 * spammer repeating the same entity. Account spread is the far better "is this
 * entity actually salient / being pushed by many accounts" signal, so persist
 * it and index it for sorting.
 */
export class EntityUniqueAccounts1780487600000 implements MigrationInterface {
  name = 'EntityUniqueAccounts1780487600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "entities"
        ADD COLUMN IF NOT EXISTS "unique_accounts" integer NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_entities_unique_accounts"
      ON "entities" ("unique_accounts")
    `);

    // Backfill existing entities so the salience sort is meaningful immediately,
    // rather than reading 0 until graph-features next runs.
    await queryRunner.query(`
      UPDATE entities e SET unique_accounts = s.cnt
      FROM (
        SELECT em.entity_id, COUNT(DISTINCT o.platform_author_id) AS cnt
        FROM entity_mentions em
        JOIN observations o ON o.observation_id = em.observation_id
        WHERE o.deleted_at IS NULL
        GROUP BY em.entity_id
      ) s
      WHERE e.entity_id = s.entity_id
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_entities_unique_accounts"`);
    await queryRunner.query(`ALTER TABLE "entities" DROP COLUMN IF EXISTS "unique_accounts"`);
  }
}
