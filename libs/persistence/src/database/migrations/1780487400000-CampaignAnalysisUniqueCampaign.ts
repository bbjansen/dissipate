import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * campaign_analysis had no uniqueness on campaign_id, so every deep-analysis
 * run inserted a fresh row — duplicate narratives stacked up per campaign and
 * the /analysis/recent widget surfaced stale copies. Now that the
 * campaign_detected trigger is actually wired (deep analysis re-runs on each
 * promotion), the deep-analysis worker upserts on campaign_id; this migration
 * adds the partial unique index that upsert targets.
 *
 * Account-level analyses (trigger_type 'high_coordination', campaign_id NULL)
 * are intentionally excluded from the index and continue to insert.
 *
 * Existing duplicates are collapsed to the most-recent row per campaign before
 * the index is created, otherwise the CREATE UNIQUE INDEX would fail.
 */
export class CampaignAnalysisUniqueCampaign1780487400000 implements MigrationInterface {
  name = 'CampaignAnalysisUniqueCampaign1780487400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Collapse duplicates: keep the newest analysis per campaign (break ties by
    // analysis_id so the delete is deterministic).
    await queryRunner.query(`
      DELETE FROM campaign_analysis a
      USING campaign_analysis b
      WHERE a.campaign_id IS NOT NULL
        AND a.campaign_id = b.campaign_id
        AND (a.created_at < b.created_at
             OR (a.created_at = b.created_at AND a.analysis_id < b.analysis_id))
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_campaign_analysis_campaign"
      ON "campaign_analysis" ("campaign_id")
      WHERE "campaign_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_campaign_analysis_campaign"`);
  }
}
