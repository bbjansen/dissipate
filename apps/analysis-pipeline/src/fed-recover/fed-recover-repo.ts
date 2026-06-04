import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ModelSnapshot as ModelSnapshotEntity } from '@dissipate/infrastructure/database/entities/model-snapshot.entity';
import type { FedRecoverRepository, ModelSnapshot } from './fed-recover.service';

@Injectable()
export class FedRecoverRepo implements FedRecoverRepository {
  constructor(
    @InjectRepository(ModelSnapshotEntity)
    private readonly repo: Repository<ModelSnapshotEntity>,
  ) {}

  async saveSnapshot(
    snapshot: Omit<ModelSnapshot, 'snapshot_id'>,
  ): Promise<Pick<ModelSnapshot, 'snapshot_id'>> {
    const entity = this.repo.create({
      model_type:       snapshot.model_type,
      checkpoint_at:    new Date(snapshot.checkpoint_at),
      weights_location: snapshot.weights_location,
      validation_f1:    snapshot.validation_f1,
      is_active:        snapshot.is_active,
    });
    const saved = await this.repo.save(entity);

    return { snapshot_id: saved.snapshot_id };
  }

  async getSnapshot(snapshotId: string): Promise<ModelSnapshot | null> {
    const row = await this.repo.findOne({
      where: { snapshot_id: snapshotId },
      select: [
        'snapshot_id',
        'model_type',
        'checkpoint_at',
        'weights_location',
        'validation_f1',
        'is_active',
      ],
    });

    if (!row) return null;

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
    const row = await this.repo.findOne({
      where: { snapshot_id: snapshotId },
      select: ['model_type'],
    });

    if (!row) return;

    const modelType = row.model_type;

    // Deactivate all snapshots of this model type
    await this.repo.update(
      { model_type: modelType, is_active: true },
      { is_active: false },
    );

    // Activate the target snapshot
    await this.repo.update({ snapshot_id: snapshotId }, { is_active: true });
  }
}
