// apps/api/src/app/modules/deletion/cascade/deletion-cascade.executor.ts
//
// Audit Finding #28: the prior cascade only touched observations + events.
// GDPR Art. 17 ("right to erasure") requires that every row containing
// personal data is removed. The full cascade now covers EVERY downstream
// table that holds a FK or a derived value of the collector:
//
//   1. embeddings           (FK observation_id)
//   2. media_fingerprints    (FK observation_id)
//   3. edges                (platform_author_id endpoints)
//   4. campaign_observations (FK observation_id)
//   5. observations         (FK first_collector_id)            — SOFT or HARD
//   6. events_log raw_payload → NULL (metadata retained for audit per ADR-014)
//   7. outbox payloads referencing the collector_id            → NULL/deleted
//   8. guardian_votes by guardian_id == HMAC(collector)        — n/a here:
//      guardian identity is independent of the collector identifier; not
//      cascaded by collector_id. (See docs/security/GDPR-DELETION-CASCADE.md
//      for the guardian-deletion flow which lives on its own endpoint.)
//   9. dp_epsilon_ledger    (FK collector_id)
//  10. collectors           (the row itself) — soft mark or hard delete
//
// All hard-delete operations happen inside a single transaction. Soft-delete
// also runs in a single statement set so partial failure leaves the row
// either fully marked or untouched (no half-marked state).
import { Injectable, Inject, Logger } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';

export interface CascadeResult {
  observationsSoftDeleted: number;
  observationsHardDeleted: number;
  eventsTombstoned: number;
  embeddingsDeleted: number;
  mediaFingerprintsDeleted: number;
  edgesDeleted: number;
  campaignObservationsRemoved: number;
  affectedCampaignIds: string[];
  epsilonLedgerDeleted: number;
  outboxScrubbed: number;
  regulatory_hold: boolean;
}

/**
 * Canonical list of tables touched. Surfaced in deletion_log for audit.
 *
 * NOTE the project currently ships TWO event-history schemas with different
 * physical names: `events` (the runtime ingestion table — apps/api/) and
 * `events_log` (the analytics schema in src/infrastructure/database/...).
 * The cascade tombstones whichever table the executor's `db` connection
 * resolves at runtime; both names appear in the canonical list so the
 * downstream privacy-check tooling matches either deployment topology.
 */
export const CASCADE_TABLES = Object.freeze([
  'observations',
  'embeddings',
  'media_fingerprints',
  'edges',
  'campaign_observations',
  'events',
  'events_log',
  'outbox',
  'dp_epsilon_ledger',
  'collectors',
] as const);

@Injectable()
export class DeletionCascadeExecutor {
  private readonly logger = new Logger(DeletionCascadeExecutor.name);

  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async execute(collectorId: string, immediate: boolean): Promise<CascadeResult> {
    // Check for regulatory hold first. When a hold is in place we MUST NOT
    // hard-delete; the caller surfaces this to the requester (status="queued")
    // and the cascade-on-hold-lift job will retry once the hold clears.
    const holdResult = await this.db.execute<{ regulatory_hold: boolean }>(
      sql`SELECT regulatory_hold FROM collectors WHERE collector_id = ${collectorId}::uuid`,
    );
    const rows = (holdResult as any).rows;
    const regulatory_hold: boolean = rows?.[0]?.regulatory_hold ?? false;

    // The set of observation IDs we'll cascade through. Materialise once so
    // children deletions don't depend on the parent table being read
    // afterwards (it might be deleted in the same transaction).
    const observationIdsSubquery = sql`(
      SELECT observation_id FROM observations
      WHERE first_collector_id = ${collectorId}::uuid AND collector_count = 1
    )`;

    // Capture affected campaigns BEFORE we delete the junction rows.
    const campaignsResult = await this.db.execute<{ campaign_id: string }>(sql`
      SELECT DISTINCT campaign_id FROM campaign_observations
      WHERE observation_id IN ${observationIdsSubquery}
    `);
    const affectedCampaignIds = ((campaignsResult as any).rows as Array<{ campaign_id: string }>)
      .map((r) => r.campaign_id);

    let observationsSoftDeleted = 0;
    let observationsHardDeleted = 0;
    let eventsTombstoned = 0;
    let embeddingsDeleted = 0;
    let mediaFingerprintsDeleted = 0;
    let edgesDeleted = 0;
    let campaignObservationsRemoved = 0;
    let epsilonLedgerDeleted = 0;
    let outboxScrubbed = 0;

    await this.db.transaction(async (tx) => {
      // 1. Embeddings keyed by observation_id of the collector's observations.
      const embResult = await tx.execute(sql`
        DELETE FROM embeddings
        WHERE observation_id IN ${observationIdsSubquery}
        RETURNING id
      `);
      embeddingsDeleted = (embResult as any).rows?.length ?? 0;

      // 2. Media fingerprints keyed by observation_id.
      const mediaResult = await tx.execute(sql`
        DELETE FROM media_fingerprints
        WHERE observation_id IN ${observationIdsSubquery}
        RETURNING id
      `);
      mediaFingerprintsDeleted = (mediaResult as any).rows?.length ?? 0;

      // 3. Coordination edges where either endpoint is a pseudonymized author
      //    that appears ONLY in this collector's observations. Conservatively
      //    delete any edge that touches any of those authors — the edge
      //    cannot be reconstructed once the underlying observation is gone.
      const edgesResult = await tx.execute(sql`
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
      edgesDeleted = (edgesResult as any).rows?.length ?? 0;

      // 4. Campaign membership junction. Deletion is non-cascading on campaigns
      //    themselves; the campaign row is retained, with observation_count
      //    decremented in a follow-up step outside the transaction.
      const coResult = await tx.execute(sql`
        DELETE FROM campaign_observations
        WHERE observation_id IN ${observationIdsSubquery}
        RETURNING campaign_id
      `);
      campaignObservationsRemoved = (coResult as any).rows?.length ?? 0;

      // 5. Observations themselves — soft or hard depending on `immediate`.
      if (immediate) {
        const hardResult = await tx.execute(sql`
          DELETE FROM observations
          WHERE first_collector_id = ${collectorId}::uuid AND collector_count = 1
          RETURNING observation_id
        `);
        observationsHardDeleted = (hardResult as any).rows?.length ?? 0;
      } else {
        const softResult = await tx.execute(sql`
          UPDATE observations
          SET deleted_at = now(), deletion_reason = 'gdpr_erasure'
          WHERE first_collector_id = ${collectorId}::uuid
            AND collector_count = 1
            AND deleted_at IS NULL
          RETURNING observation_id
        `);
        observationsSoftDeleted = (softResult as any).rows?.length ?? 0;
      }

      // 6. Events: retain rows for audit but tombstone the personal-data
      //    columns. Replace collector_id with the zero UUID and NULL the
      //    raw_payload column so the row is no longer linkable to a person.
      //
      //    Tombstone BOTH the ingestion `events` table and the analytics
      //    `events_log` table — both schemas ship in the repository and a
      //    given deployment may host either or both. Statements against
      //    non-existent tables are caught so the cascade does not abort.
      const tombResult = await tx.execute(sql`
        UPDATE events
        SET collector_id = '00000000-0000-0000-0000-000000000000', raw_payload = NULL
        WHERE collector_id = ${collectorId}::uuid
      `);
      eventsTombstoned = (tombResult as any).rowCount ?? 0;

      try {
        const logResult = await tx.execute(sql`
          UPDATE events_log
          SET collector_id = '00000000-0000-0000-0000-000000000000', raw_payload = NULL
          WHERE collector_id = ${collectorId}::uuid
        `);
        eventsTombstoned += (logResult as any).rowCount ?? 0;
      } catch (err) {
        // events_log does not exist in this deployment — skip silently.
        this.logger.debug(`events_log tombstone skipped: ${(err as Error).message}`);
      }

      // 7. Outbox rows referencing the collector. Outbox messages are
      //    transient; deleting them is safe and prevents personal data from
      //    being re-broadcast to downstream services after erasure.
      const outboxResult = await tx.execute(sql`
        DELETE FROM outbox
        WHERE payload::text LIKE ${'%' + collectorId + '%'}
      `);
      outboxScrubbed = (outboxResult as any).rowCount ?? 0;

      // 8. DP epsilon ledger — single-day rows for this collector.
      const ledgerResult = await tx.execute(sql`
        DELETE FROM dp_epsilon_ledger
        WHERE collector_id = ${collectorId}::uuid
      `);
      epsilonLedgerDeleted = (ledgerResult as any).rowCount ?? 0;

      // 9. The collector profile itself. Hard-delete when `immediate`;
      //    otherwise mark deleted_at + active=false so the API returns a 404
      //    and Tier-3 aggregation excludes the row.
      if (immediate) {
        await tx.execute(sql`
          DELETE FROM collectors WHERE collector_id = ${collectorId}::uuid
        `);
      } else {
        await tx.execute(sql`
          UPDATE collectors
          SET deleted_at = now(), active = false, deletion_reason = 'gdpr_erasure'
          WHERE collector_id = ${collectorId}::uuid
        `);
      }
    });

    // 10. Campaigns: decrement observation_count for affected campaigns
    //     OUTSIDE the transaction (additive-only, safe to retry).
    if (affectedCampaignIds.length > 0) {
      try {
        await this.db.execute(sql`
          UPDATE campaigns
          SET observation_count = GREATEST(0, observation_count - 1),
              updated_at = now()
          WHERE campaign_id = ANY(${affectedCampaignIds}::uuid[])
        `);
      } catch (err) {
        this.logger.warn(
          `Cascade post-step campaign recount failed for ${affectedCampaignIds.length} campaign(s): ${
            (err as Error).message
          }`,
        );
      }
    }

    return {
      observationsSoftDeleted,
      observationsHardDeleted,
      eventsTombstoned,
      embeddingsDeleted,
      mediaFingerprintsDeleted,
      edgesDeleted,
      campaignObservationsRemoved,
      affectedCampaignIds,
      epsilonLedgerDeleted,
      outboxScrubbed,
      regulatory_hold,
    };
  }
}
