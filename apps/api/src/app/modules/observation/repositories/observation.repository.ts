import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { Observation } from '@dissipate/infrastructure/database/entities/observation.entity';
import { PlatformType } from '../../../../../../../libs/domain/src/enums/platform-type.enum';

export type NewObservation = Partial<Observation>;
export type { Observation };

@Injectable()
export class ObservationRepository extends BaseRepository {
  protected readonly cachePrefix = 'observation';

  constructor(
    @InjectRepository(Observation) private readonly repo: Repository<Observation>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async insert(data: NewObservation): Promise<Observation | null> {
    try {
      const entity = this.repo.create(data);
      return await this.repo.save(entity);
    } catch (err: unknown) {
      // Honour ON CONFLICT DO NOTHING semantics: a unique-constraint violation
      // is a deduplicated insert, not a hard error.
      const code = (err as { code?: string } | undefined)?.code;
      if (code === '23505') {
        return null;
      }
      throw err;
    }
  }

  async incrementCollectorOverlap(platform: PlatformType, platformPostId: string): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .update(Observation)
      .set({
        collector_count: () => `collector_count + 1`,
        last_seen_at: () => `now()`,
        updated_at: () => `now()`,
      })
      .where('platform = :platform', { platform })
      .andWhere('platform_post_id = :postId', { postId: platformPostId })
      .execute();
  }
}
