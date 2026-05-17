// src/infrastructure/database/repositories/observations.repository.ts
import { getDb } from '../connection';
import { observations } from '../schema/observations.schema';
import { collectors } from '../schema/collectors.schema';
import { and, eq, gte, lte, isNull } from 'drizzle-orm';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';

export type ObservationInsert = InferInsertModel<typeof observations>;
export type ObservationSelect = InferSelectModel<typeof observations>;

export interface FindByAuthorOptions {
  platformAuthorId: string;
  platform: ObservationInsert['platform'];
  from: Date;
  to: Date;
}

export class ObservationsRepository {
  private get db() {
    return getDb();
  }

  async insert(data: ObservationInsert): Promise<ObservationSelect> {
    const [row] = await this.db
      .insert(observations)
      .values(data)
      .returning();
    return row!;
  }

  async findByAuthor(opts: FindByAuthorOptions): Promise<ObservationSelect[]> {
    return this.db
      .select()
      .from(observations)
      .where(
        and(
          eq(observations.platformAuthorId, opts.platformAuthorId),
          eq(observations.platform, opts.platform),
          gte(observations.observedAt, opts.from),
          lte(observations.observedAt, opts.to),
          isNull(observations.deletedAt),
        ),
      )
      .orderBy(observations.observedAt);
  }

  async findByTextHash(textHash: string): Promise<ObservationSelect[]> {
    return this.db
      .select()
      .from(observations)
      .where(
        and(
          eq(observations.textHash, textHash),
          isNull(observations.deletedAt),
        ),
      );
  }

  /**
   * Returns true when a legal or regulatory hold is active for this collector.
   * Callers must check this before invoking gdprCascadeDelete and pass the result
   * as the `regulatoryHold` option so the audit log records the correct hold state.
   */
  async checkRegulatoryHold(collectorId: string): Promise<boolean> {
    const result = await this.db
      .select({ regulatory_hold: collectors.regulatoryHold })
      .from(collectors)
      .where(eq(collectors.collectorId, collectorId))
      .limit(1);
    return result[0]?.regulatory_hold ?? false;
  }
}
