import { Injectable } from '@nestjs/common';
import { eq, desc } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { observationAnnotations } from '../../../../../../../infrastructure/database/schema/observation-annotations.schema';

type Annotation = typeof observationAnnotations.$inferSelect;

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

  async createAnnotation(params: CreateAnnotationParams): Promise<Annotation> {
    const [entry] = await this.db
      .insert(observationAnnotations)
      .values({
        observation_id: params.observation_id,
        campaign_id: params.campaign_id ?? null,
        author_id: params.author_id,
        author_role: params.author_role,
        content: params.content,
        tag: params.tag ?? null,
      })
      .returning();

    await this.invalidate(`obs:${params.observation_id}`);
    return entry!;
  }

  async getAnnotations(observationId: string): Promise<Annotation[]> {
    return this.cached<Annotation[]>(`obs:${observationId}`, 15_000, async () => {
      return this.db
        .select()
        .from(observationAnnotations)
        .where(eq(observationAnnotations.observation_id, observationId))
        .orderBy(desc(observationAnnotations.created_at));
    });
  }
}
