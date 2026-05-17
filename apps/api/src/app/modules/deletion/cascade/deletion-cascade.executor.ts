import { Injectable, Inject, Logger } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';

export interface CascadeResult {
  observationsSoftDeleted: number;
  observationsHardDeleted: number;
  eventsTombstoned: number;
  affectedCampaignIds: string[];
  regulatory_hold: boolean;
}

@Injectable()
export class DeletionCascadeExecutor {
  private readonly logger = new Logger(DeletionCascadeExecutor.name);

  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async execute(collectorId: string, immediate: boolean): Promise<CascadeResult> {
    // Check for regulatory hold
    const holdResult = await this.db.execute<{ regulatory_hold: boolean }>(
      sql`SELECT regulatory_hold FROM collectors WHERE collector_id = ${collectorId}`,
    );
    const rows = (holdResult as any).rows;
    const regulatory_hold: boolean = rows?.[0]?.regulatory_hold ?? false;

    let softCount = 0;
    if (immediate) {
      await this.db.execute(
        sql`DELETE FROM observations
            WHERE first_collector_id = ${collectorId} AND collector_count = 1`,
      );
    } else {
      // Soft-delete observations where first_collector_id = collectorId AND collector_count = 1
      const softDeleteResult = await this.db.execute(
        sql`UPDATE observations SET deleted_at = now(), deletion_reason = 'gdpr_erasure'
            WHERE first_collector_id = ${collectorId} AND collector_count = 1 AND deleted_at IS NULL
            RETURNING observation_id`,
      );
      softCount = (softDeleteResult as any).rows?.length ?? 0;
    }

    // Tombstone events: replace collector_id with zero UUID, null out raw_payload
    const tombstoneResult = await this.db.execute(
      sql`UPDATE events SET collector_id = '00000000-0000-0000-0000-000000000000', raw_payload = NULL
          WHERE collector_id = ${collectorId}`,
    );
    const tombstoneCount = (tombstoneResult as any).rowCount ?? 0;

    // Soft-delete the collector record
    await this.db.execute(
      sql`UPDATE collectors SET deleted_at = now(), active = false WHERE collector_id = ${collectorId}`,
    );

    return {
      observationsSoftDeleted: softCount,
      observationsHardDeleted: 0,
      eventsTombstoned: tombstoneCount,
      affectedCampaignIds: [],
      regulatory_hold,
    };
  }
}
