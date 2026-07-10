import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * accounts.profile_embedding was declared vector(128) but there is no 128-dim
 * embedder in the system — observation text embeddings are vector(384)
 * (all-MiniLM-L6-v2). An account's profile embedding is the centroid of its
 * observation embeddings, so the column must live in the same 384-d space.
 *
 * The column is empty (never populated), so we drop the HNSW index, drop and
 * re-add the column at vector(384), and recreate the index.
 */
export class AccountProfileEmbedding3841780487700000 implements MigrationInterface {
  name = 'AccountProfileEmbedding3841780487700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_accounts_profile_embedding_hnsw"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "profile_embedding"`);
    await queryRunner.query(`ALTER TABLE "accounts" ADD COLUMN "profile_embedding" vector(384)`);
    await queryRunner.query(`
      CREATE INDEX "idx_accounts_profile_embedding_hnsw"
        ON "accounts" USING hnsw ("profile_embedding" vector_cosine_ops)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_accounts_profile_embedding_hnsw"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "profile_embedding"`);
    await queryRunner.query(`ALTER TABLE "accounts" ADD COLUMN "profile_embedding" vector(128)`);
    await queryRunner.query(`
      CREATE INDEX "idx_accounts_profile_embedding_hnsw"
        ON "accounts" USING hnsw ("profile_embedding" vector_cosine_ops)
    `);
  }
}
