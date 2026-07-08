import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HNSW indexes for pgvector cosine-distance similarity search. TypeORM's
 * @Index decorator has no way to set the access method (`USING hnsw`) or
 * the operator class (`vector_cosine_ops`), so these are hand-written.
 *
 * Naming convention: `idx_<table>_<column>_hnsw` so the next dev can grep
 * for "_hnsw" to find every HNSW index in the schema.
 */
export class CreateVectorIndexes1780486994200 implements MigrationInterface {
  name = 'CreateVectorIndexes1780486994200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX idx_observations_embedding_hnsw
        ON observations USING hnsw (embedding vector_cosine_ops)
    `);
    await queryRunner.query(`
      CREATE INDEX idx_accounts_profile_embedding_hnsw
        ON accounts USING hnsw (profile_embedding vector_cosine_ops)
    `);
    await queryRunner.query(`
      CREATE INDEX idx_embeddings_vector_hnsw
        ON embeddings USING hnsw (embedding_vector vector_cosine_ops)
    `);
    await queryRunner.query(`
      CREATE INDEX idx_media_fingerprints_clip_hnsw
        ON media_fingerprints USING hnsw (clip_embedding vector_cosine_ops)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_media_fingerprints_clip_hnsw`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_embeddings_vector_hnsw`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_accounts_profile_embedding_hnsw`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_observations_embedding_hnsw`);
  }
}
