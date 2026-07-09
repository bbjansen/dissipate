import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The Radar scanner (POST /v1/radar/scans) records each network scan in a
 * `radar_scans` row so the dashboard can poll scan status (/scans/current),
 * render scan history (/scans), and derive network coverage (/network). Before
 * this migration the table did not exist, so every scanner endpoint 404'd and
 * the Quarantine / ScanStatus / ScanHistory / NetworkHealth panels rendered
 * empty stubs.
 *
 * `results_json` stores the flagged-account payload produced by the scan so the
 * threat panels can be served without re-evaluating the network.
 */
export class CreateRadarScans1780487200000 implements MigrationInterface {
  name = 'CreateRadarScans1780487200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "radar_scans" (
        "scan_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "requested_at" timestamptz NOT NULL DEFAULT now(),
        "started_at" timestamptz,
        "completed_at" timestamptz,
        "accounts_scanned" integer NOT NULL DEFAULT 0,
        "threats_found" integer NOT NULL DEFAULT 0,
        "duration_ms" integer NOT NULL DEFAULT 0,
        "results_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "error" text,
        CONSTRAINT "PK_radar_scans" PRIMARY KEY ("scan_id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_radar_scans_user_requested"
      ON "radar_scans" ("user_id", "requested_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_radar_scans_user_requested"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "radar_scans"`);
  }
}
