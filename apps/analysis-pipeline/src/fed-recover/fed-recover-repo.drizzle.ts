import { Injectable, Inject } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { modelSnapshots } from '../../../../infrastructure/database/schema/model-snapshots.schema';
import type { FedRecoverRepository, ModelSnapshot } from './fed-recover.service';

@Injectable()
export class FedRecoverRepoDrizzle implements FedRecoverRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async saveSnapshot(
    snapshot: Omit<ModelSnapshot, 'snapshot_id'>,
  ): Promise<Pick<ModelSnapshot, 'snapshot_id'>> {
    const rows = await this.db
      .insert(modelSnapshots)
      .values({
        model_type:       snapshot.model_type,
        checkpoint_at:    new Date(snapshot.checkpoint_at),
        weights_location: snapshot.weights_location,
        validation_f1:    snapshot.validation_f1,
        is_active:        snapshot.is_active,
      })
      .returning({ snapshot_id: modelSnapshots.snapshot_id });

    return { snapshot_id: rows[0].snapshot_id };
  }

  async getSnapshot(snapshotId: string): Promise<ModelSnapshot | null> {
    const rows = await this.db
      .select({
        snapshot_id:      modelSnapshots.snapshot_id,
        model_type:       modelSnapshots.model_type,
        checkpoint_at:    modelSnapshots.checkpoint_at,
        weights_location: modelSnapshots.weights_location,
        validation_f1:    modelSnapshots.validation_f1,
        is_active:        modelSnapshots.is_active,
      })
      .from(modelSnapshots)
      .where(eq(modelSnapshots.snapshot_id, snapshotId))
      .limit(1);

    if (rows.length === 0) return null;

    const row = rows[0];
    return {
      snapshot_id:      row.snapshot_id,
      model_type:       row.model_type,
      checkpoint_at:    row.checkpoint_at.toISOString(),
      weights_location: row.weights_location,
      validation_f1:    row.validation_f1,
      is_active:        row.is_active,
    };
  }

  async markSnapshotActive(snapshotId: string): Promise<void> {
    // First get the model_type so we can deactivate other snapshots of the same type
    const rows = await this.db
      .select({ model_type: modelSnapshots.model_type })
      .from(modelSnapshots)
      .where(eq(modelSnapshots.snapshot_id, snapshotId))
      .limit(1);

    if (rows.length === 0) return;

    const modelType = rows[0].model_type;

    // Deactivate all snapshots of this model type
    await this.db
      .update(modelSnapshots)
      .set({ is_active: false })
      .where(and(
        eq(modelSnapshots.model_type, modelType),
        eq(modelSnapshots.is_active, true),
      ));

    // Activate the target snapshot
    await this.db
      .update(modelSnapshots)
      .set({ is_active: true })
      .where(eq(modelSnapshots.snapshot_id, snapshotId));
  }
}
