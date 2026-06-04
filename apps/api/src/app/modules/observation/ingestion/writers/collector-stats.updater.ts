import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/**
 * Atomically bumps the collector's submission counters. Duplicates
 * count toward `total_submissions` but NOT toward `accepted_submissions`
 * or `unique_observations`.
 */
@Injectable()
export class CollectorStatsUpdater {
  async bump(tx: EntityManager, collectorId: string, isDuplicate: boolean): Promise<void> {
    await tx.query(
      `UPDATE collectors
       SET total_submissions = total_submissions + 1,
           accepted_submissions = accepted_submissions + (CASE WHEN $1 THEN 0 ELSE 1 END),
           unique_observations = unique_observations + (CASE WHEN $1 THEN 0 ELSE 1 END),
           last_active_at = now(),
           updated_at = now()
       WHERE collector_id = $2`,
      [isDuplicate, collectorId]
    );
  }
}
