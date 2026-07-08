import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Moves the remaining runtime DDL out of the Python/TS workers and into
 * migration ownership (companion to GraphMetricColumnsAndEdgeDedup, which
 * did accounts/edges). Sites removed in the same change:
 *   - graph-features: `campaigns` cohesion columns (sql_metrics.py),
 *     `graph_snapshots` table (batch_analysis.py)
 *   - clip-embeddings + steganalysis: `media_fingerprints` phash/stego cols
 *   - cognitive-enrichment: redundant `observations` column loop (already
 *     in Baseline — nothing added here) + `entity_edges` table
 *   - llm-router: redundant `llm_calls` CREATE (already in Baseline)
 *
 * All guarded with IF NOT EXISTS so it applies cleanly on a DB that already
 * has some of these from prior runtime runs.
 */
export class OwnRemainingRuntimeSchema1780486994700 implements MigrationInterface {
  name = 'OwnRemainingRuntimeSchema1780486994700';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // campaigns — cohesion metrics written by graph-features
    await queryRunner.query(
      `ALTER TABLE "campaigns"
        ADD COLUMN IF NOT EXISTS "internal_edge_density" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "avg_coordination_score" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "member_edge_count" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "entity_count" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "top_entities" jsonb NOT NULL DEFAULT '[]'`
    );

    // media_fingerprints — perceptual hashes (clip-embeddings) + stego (steganalysis).
    // NOTE: "phash" here is distinct from the existing "p_hash" base column.
    await queryRunner.query(
      `ALTER TABLE "media_fingerprints"
        ADD COLUMN IF NOT EXISTS "phash" text,
        ADD COLUMN IF NOT EXISTS "dhash" text,
        ADD COLUMN IF NOT EXISTS "ahash" text,
        ADD COLUMN IF NOT EXISTS "whash" text,
        ADD COLUMN IF NOT EXISTS "stego_model" text,
        ADD COLUMN IF NOT EXISTS "stego_confidence" real,
        ADD COLUMN IF NOT EXISTS "stego_detected_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "stego_metadata" jsonb`
    );

    // graph_snapshots — graph-wide snapshot blobs (graph-features batch job).
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "graph_snapshots" (
        "id" SERIAL PRIMARY KEY,
        "snapshot_data" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )`
    );

    // entity_edges — entity co-occurrence graph (cognitive + graph-features).
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "entity_edges" (
        "source_entity_id" uuid NOT NULL REFERENCES "entities"("entity_id") ON DELETE CASCADE,
        "target_entity_id" uuid NOT NULL REFERENCES "entities"("entity_id") ON DELETE CASCADE,
        "edge_type" text NOT NULL DEFAULT 'cooccurrence',
        "weight" integer NOT NULL DEFAULT 1,
        "first_seen_at" timestamptz NOT NULL DEFAULT now(),
        "last_seen_at" timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY ("source_entity_id", "target_entity_id", "edge_type")
      )`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_entity_edges_source" ON "entity_edges" ("source_entity_id")`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_entity_edges_target" ON "entity_edges" ("target_entity_id")`
    );

    // Composite index the temporal-features worker's timestamp fetch needs
    // (was a docstring "recommended migration"; now owned here). Plain
    // CREATE INDEX (not CONCURRENTLY) is fine inside a migration transaction.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "ix_observations_author_platform_deleted_observed"
        ON "observations" ("platform_author_id", "platform", "deleted_at", "observed_at" DESC)`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "ix_observations_author_platform_deleted_observed"`
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "entity_edges"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "graph_snapshots"`);
    await queryRunner.query(
      `ALTER TABLE "media_fingerprints"
        DROP COLUMN IF EXISTS "stego_metadata",
        DROP COLUMN IF EXISTS "stego_detected_at",
        DROP COLUMN IF EXISTS "stego_confidence",
        DROP COLUMN IF EXISTS "stego_model",
        DROP COLUMN IF EXISTS "whash",
        DROP COLUMN IF EXISTS "ahash",
        DROP COLUMN IF EXISTS "dhash",
        DROP COLUMN IF EXISTS "phash"`
    );
    await queryRunner.query(
      `ALTER TABLE "campaigns"
        DROP COLUMN IF EXISTS "top_entities",
        DROP COLUMN IF EXISTS "entity_count",
        DROP COLUMN IF EXISTS "member_edge_count",
        DROP COLUMN IF EXISTS "avg_coordination_score",
        DROP COLUMN IF EXISTS "internal_edge_density"`
    );
  }
}
