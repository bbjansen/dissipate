import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Brings graph-metric columns and the edge dedup key under migration
 * ownership. These were previously ALTER-added at runtime by the Python
 * graph-features worker (`ensure_graph_metric_columns` /
 * `ensure_sql_metric_columns`), which:
 *   - ran only after BATCH_INTERVAL observations, so the columns were
 *     absent on a fresh DB and the ml-ensemble worker failed every job on
 *     `column a.pagerank does not exist`;
 *   - never created the unique key the graph worker's `ON CONFLICT`
 *     upsert requires, so every edge upsert failed and `edges` stayed
 *     empty (dashboard showed EDGES: 0, empty Network graph).
 *
 * The runtime DDL is removed from the workers in the same change; this
 * migration is now the single source of truth. `IF NOT EXISTS` guards make
 * it safe to apply on a DB that already has some columns from a prior
 * runtime run.
 */
export class GraphMetricColumnsAndEdgeDedup1780486994600 implements MigrationInterface {
  name = 'GraphMetricColumnsAndEdgeDedup1780486994600';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Graph-metric columns on accounts (types match the prior runtime DDL).
    await queryRunner.query(
      `ALTER TABLE "accounts"
        ADD COLUMN IF NOT EXISTS "pagerank" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "eigenvector_centrality" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "posting_entropy" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "hashtag_entropy" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "clique_score" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "clustering_coefficient" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "behavioral_drift" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "acf_lag1" double precision NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "degree_centrality" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "co_timing_degree" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "co_content_degree" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "identity_cluster_id" text`
    );

    // Unique dedup key for the edges upsert. Safe as a plain create because
    // the failing upsert means edges is empty; guarded by IF NOT EXISTS.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_edges_dedup" ON "edges" ("source_platform_author_id", "target_platform_author_id", "platform", "edge_type")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."uq_edges_dedup"`);
    await queryRunner.query(
      `ALTER TABLE "accounts"
        DROP COLUMN IF EXISTS "identity_cluster_id",
        DROP COLUMN IF EXISTS "co_content_degree",
        DROP COLUMN IF EXISTS "co_timing_degree",
        DROP COLUMN IF EXISTS "degree_centrality",
        DROP COLUMN IF EXISTS "acf_lag1",
        DROP COLUMN IF EXISTS "behavioral_drift",
        DROP COLUMN IF EXISTS "clustering_coefficient",
        DROP COLUMN IF EXISTS "clique_score",
        DROP COLUMN IF EXISTS "hashtag_entropy",
        DROP COLUMN IF EXISTS "posting_entropy",
        DROP COLUMN IF EXISTS "eigenvector_centrality",
        DROP COLUMN IF EXISTS "pagerank"`
    );
  }
}
