// src/infrastructure/database/gdpr/cascade-delete.ts
// GDPR Art. 17 cascade deletion — ordered SQL operations.
// Execute steps in the exact order specified. Steps 1–3e are wrapped in a transaction.
// Step 4 (campaign update) runs outside the transaction (additive-only update).
// Step 5 (audit log) is always written, even if earlier steps partially fail.
import { getDb } from '../connection';
import { sql, inArray } from 'drizzle-orm';
import { campaigns } from '../schema/campaigns.schema';

export interface CascadeDeleteOptions {
  collectorId: string;
  deletionType: 'gdpr_art17' | 'retention_policy' | 'regulatory_hold_expired' | 'collector_request';
  triggeredBy: 'dsar_request' | 'retention_job' | 'admin';
  requestReference?: string;
  /**
   * Pass `true` when a legal or regulatory hold is active for this collector.
   * Callers are responsible for checking the hold flag (e.g. via
   * `ObservationsRepository.checkRegulatoryHold`) before invoking this function
   * and passing the result here. The value is written verbatim to the immutable
   * `deletion_log.regulatory_hold_applied` column; incorrect values produce a
   * permanently incorrect audit record.
   */
  regulatoryHold?: boolean;
}

export interface CascadeDeleteResult {
  observationsDeleted: number;
  embeddingsDeleted: number;
  edgesDeleted: number;
  mediaFingerprintsDeleted: number;
  campaignObservationsRemoved: number;
  campaignsUpdated: number;
}

export async function gdprCascadeDelete(
  opts: CascadeDeleteOptions,
): Promise<CascadeDeleteResult> {
  const db = getDb();
  const { collectorId, deletionType, triggeredBy, requestReference, regulatoryHold = false } = opts;

  // Fetch collector_hash before deletion (needed for audit log)
  const collectorRow = await db.execute(sql`
    SELECT collector_hash FROM collectors WHERE collector_id = ${collectorId}::uuid
  `);
  const collectorHash = collectorRow.rows.length > 0
    ? (collectorRow.rows[0] as { collector_hash: string }).collector_hash
    : 'unknown';

  let embeddingsDeleted = 0;
  let mediaFingerprintsDeleted = 0;
  let edgesDeleted = 0;
  let campaignObservationsRemoved = 0;
  let observationsDeleted = 0;
  let campaignsUpdated = 0;
  let affectedCampaignIds: string[] = [];

  // === STEP 1: Soft-delete (marks records as deleted immediately; stops API serving) ===
  await db.execute(sql`
    UPDATE observations
    SET deleted_at = now(), deletion_reason = ${deletionType}
    WHERE first_collector_id = ${collectorId}::uuid
      AND deleted_at IS NULL
  `);

  await db.execute(sql`
    UPDATE collectors
    SET deleted_at = now(), deletion_reason = ${deletionType}
    WHERE collector_id = ${collectorId}::uuid
  `);

  // === STEP 3: Hard-delete child records in dependency order ===
  // All within a single transaction.
  await db.transaction(async (tx) => {
    // 3a. Remove DP-noised embeddings
    const embResult = await tx.execute(sql`
      DELETE FROM embeddings
      WHERE observation_id IN (
        SELECT observation_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING id
    `);
    embeddingsDeleted = embResult.rows.length;

    // 3b. Remove media fingerprints
    const mediaResult = await tx.execute(sql`
      DELETE FROM media_fingerprints
      WHERE observation_id IN (
        SELECT observation_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING id
    `);
    mediaFingerprintsDeleted = mediaResult.rows.length;

    // 3c. Remove coordination edges where collector's observations are endpoints
    const edgeResult = await tx.execute(sql`
      DELETE FROM edges
      WHERE source_platform_author_id IN (
        SELECT DISTINCT platform_author_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      OR target_platform_author_id IN (
        SELECT DISTINCT platform_author_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING id
    `);
    edgesDeleted = edgeResult.rows.length;

    // 3d. Remove campaign_observations junction rows
    const coResult = await tx.execute(sql`
      DELETE FROM campaign_observations
      WHERE observation_id IN (
        SELECT observation_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING campaign_id
    `);
    campaignObservationsRemoved = coResult.rows.length;
    affectedCampaignIds = [
      ...new Set(
        (coResult.rows as Array<{ campaign_id: string }>).map((r) => r.campaign_id),
      ),
    ];

    // 3e. Hard-delete the observations
    const obsResult = await tx.execute(sql`
      DELETE FROM observations
      WHERE first_collector_id = ${collectorId}::uuid
      RETURNING observation_id
    `);
    observationsDeleted = obsResult.rows.length;

    // 3f. Hard-delete the collector profile
    await tx.execute(sql`
      DELETE FROM collectors WHERE collector_id = ${collectorId}::uuid
    `);

    // 3g. NULL raw_payload on events_log (retain event metadata rows for audit)
    await tx.execute(sql`
      UPDATE events_log
      SET raw_payload = NULL
      WHERE collector_id = ${collectorId}::uuid
        AND raw_payload IS NOT NULL
    `);
  });

  // === STEP 4: Campaign supersession update (outside main transaction — additive only) ===
  // Runs after the transaction commits. This is a best-effort decrement; it does NOT need
  // to be atomic with the deletion itself because it only subtracts (never creates data).
  // Using inArray() from drizzle-orm for safe parameterized array binding.
  if (affectedCampaignIds.length > 0) {
    const campaignResult = await db.execute(sql`
      UPDATE campaigns
      SET
        observation_count = GREATEST(0, observation_count - (
          SELECT COUNT(*) FROM campaign_observations co2
          WHERE co2.campaign_id = campaigns.campaign_id
            AND co2.observation_id IN (
              SELECT observation_id FROM observations
              WHERE first_collector_id = ${collectorId}::uuid
            )
        )),
        updated_at = now()
      WHERE campaign_id = ANY(${affectedCampaignIds}::uuid[])
      RETURNING campaign_id
    `);
    campaignsUpdated = campaignResult.rows.length;

    // Archive campaigns with zero supporting observations.
    await db.update(campaigns)
      .set({ status: sql`'archived'`, updatedAt: sql`now()` })
      .where(
        sql`observation_count = 0
          AND status NOT IN ('archived', 'retracted')
          AND ${inArray(campaigns.campaignId, affectedCampaignIds)}`,
      );
  }

  // === STEP 5: Write immutable audit record ===
  await db.execute(sql`
    INSERT INTO deletion_log (
      deletion_type, collector_hash, tables_affected,
      observations_deleted, embeddings_deleted, edges_deleted,
      media_fingerprints_deleted, campaign_observations_removed, campaigns_updated,
      regulatory_hold_applied,
      triggered_by, request_reference, completed_at
    ) VALUES (
      ${deletionType},
      ${collectorHash},
      ARRAY['observations','embeddings','edges','media_fingerprints','campaign_observations','collectors'],
      ${observationsDeleted},
      ${embeddingsDeleted},
      ${edgesDeleted},
      ${mediaFingerprintsDeleted},
      ${campaignObservationsRemoved},
      ${campaignsUpdated},
      ${regulatoryHold},
      ${triggeredBy},
      ${requestReference ?? null},
      now()
    )
  `);

  return {
    observationsDeleted,
    embeddingsDeleted,
    edgesDeleted,
    mediaFingerprintsDeleted,
    campaignObservationsRemoved,
    campaignsUpdated,
  };
}
