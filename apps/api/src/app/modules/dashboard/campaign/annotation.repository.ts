import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { ObservationAnnotation } from '@dissipate/infrastructure/database/entities/observation-annotation.entity';

type Annotation = ObservationAnnotation;

export type AnnotationTag = 'evidence' | 'false_positive' | 'needs_review' | 'key_finding';

export interface CreateAnnotationParams {
  observation_id: string;
  campaign_id?: string;
  author_id: string;
  author_role: string;
  content: string;
  tag?: AnnotationTag;
}

@Injectable()
export class AnnotationRepository extends BaseRepository {
  protected readonly cachePrefix = 'annotation';

  constructor(
    @InjectRepository(ObservationAnnotation)
    private readonly repo: Repository<ObservationAnnotation>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async createAnnotation(params: CreateAnnotationParams): Promise<Annotation> {
    const entity = this.repo.create({
      observation_id: params.observation_id,
      campaign_id: params.campaign_id ?? null,
      author_id: params.author_id,
      author_role: params.author_role,
      content: params.content,
      tag: params.tag ?? null,
    } as unknown as Partial<ObservationAnnotation>);
    const entry = await this.repo.save(entity);

    await this.invalidate(`obs:${params.observation_id}`);
    return entry;
  }

  async getAnnotations(observationId: string): Promise<Annotation[]> {
    return this.cached<Annotation[]>(`obs:${observationId}`, 15_000, async () => {
      return this.repo.find({
        where: { observation_id: observationId },
        order: { created_at: 'DESC' },
      });
    });
  }
}
