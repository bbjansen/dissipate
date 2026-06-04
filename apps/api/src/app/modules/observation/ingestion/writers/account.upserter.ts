import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/**
 * UPSERT into `accounts` so downstream workers can always find the
 * author for an observation, regardless of whether this is the first
 * sighting or the Nth duplicate.
 */
@Injectable()
export class AccountUpserter {
  async upsert(tx: EntityManager, platformAuthorId: string, platform: string): Promise<void> {
    await tx.query(
      `INSERT INTO accounts (platform_author_id, platform, first_seen_at, last_seen_at, observation_count)
       VALUES ($1, $2, now(), now(), 1)
       ON CONFLICT (platform_author_id) DO UPDATE SET
         last_seen_at = now(),
         observation_count = accounts.observation_count + 1,
         updated_at = now()`,
      [platformAuthorId, platform]
    );
  }
}
