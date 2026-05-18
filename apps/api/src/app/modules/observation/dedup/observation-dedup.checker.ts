import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { EventRepository } from '../repositories/event.repository';

export interface DedupResult {
  isDuplicate: boolean;
  contentHash: string;
}

const DEDUP_TTL_MS = 86_400_000; // 24 hours

@Injectable()
export class ObservationDedupChecker {
  constructor(
    private readonly cache: CacheService,
    private readonly eventRepo: EventRepository,
  ) {}

  async check(platform: string, platformAuthorId: string, platformPostId: string): Promise<DedupResult> {
    const contentHash = createHash('sha256')
      .update(`${platform}:${platformAuthorId}:${platformPostId}`)
      .digest('hex');
    const cacheKey = `dedup:${contentHash}`;

    const cached = await this.cache.get<string>(cacheKey);
    if (cached !== undefined) {
      return { isDuplicate: true, contentHash };
    }

    const existing = await this.eventRepo.findByPayloadHash(contentHash);
    // Backfill cache regardless of result so future checks are fast
    await this.cache.set(cacheKey, '1', DEDUP_TTL_MS);

    return { isDuplicate: existing !== null, contentHash };
  }
}
