import { Injectable, Inject } from '@nestjs/common';
import { createHash } from 'crypto';
import type { Redis } from 'ioredis';
import { REDIS_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { EventRepository } from '../repositories/event.repository';

export interface DedupResult {
  isDuplicate: boolean;
  contentHash: string;
}

const DEDUP_TTL_S = 86400; // 24 hours

@Injectable()
export class ObservationDedupChecker {
  constructor(
    @Inject(REDIS_CONNECTION) private readonly redis: Redis,
    private readonly eventRepo: EventRepository,
  ) {}

  async check(platform: string, platformAuthorId: string, platformPostId: string): Promise<DedupResult> {
    const contentHash = createHash('sha256')
      .update(`${platform}:${platformAuthorId}:${platformPostId}`)
      .digest('hex');
    const cacheKey = `dedup:${contentHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached !== null) {
      return { isDuplicate: true, contentHash };
    }

    const existing = await this.eventRepo.findByPayloadHash(contentHash);
    // Backfill cache regardless of result so future checks are fast
    await this.redis.set(cacheKey, '1', 'EX', DEDUP_TTL_S);

    return { isDuplicate: existing !== null, contentHash };
  }
}
