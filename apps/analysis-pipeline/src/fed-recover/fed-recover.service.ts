import { Injectable, Inject } from '@nestjs/common';
import { FED_RECOVER_REPO } from './fed-recover-repo.token';
import { FED_RECOVER_AMQP } from './fed-recover-amqp.token';

export interface ModelSnapshot {
  snapshot_id: string;
  model_type: string;
  checkpoint_at: string;
  /**
   * Full S3 path including bucket prefix and key.
   * Format: `dissipate-ml-checkpoints/weights/{model_name}/{version}/checkpoint.safetensors`
   * Example: `dissipate-ml-checkpoints/weights/bot_scorer/v1.2.3/checkpoint.safetensors`
   */
  weights_location: string;
  validation_f1: number;
  is_active: boolean;
}

export interface FedRecoverRepository {
  saveSnapshot(snapshot: Omit<ModelSnapshot, 'snapshot_id'>): Promise<Pick<ModelSnapshot, 'snapshot_id'>>;
  getSnapshot(snapshotId: string): Promise<ModelSnapshot | null>;
  markSnapshotActive(snapshotId: string): Promise<void>;
}

export interface FedRecoverAmqp {
  publish(exchange: string, routingKey: string, payload: unknown): Promise<void>;
}

@Injectable()
export class FedRecoverService {
  constructor(
    @Inject(FED_RECOVER_REPO) private readonly repo: FedRecoverRepository,
    @Inject(FED_RECOVER_AMQP) private readonly amqp: FedRecoverAmqp,
  ) {}

  /**
   * Persists a model weight snapshot record.
   * Called when the Retraining Pipeline produces a new validated checkpoint.
   */
  async saveSnapshot(
    snapshot: Omit<ModelSnapshot, 'snapshot_id'>,
  ): Promise<Pick<ModelSnapshot, 'snapshot_id'>> {
    return this.repo.saveSnapshot(snapshot);
  }

  /**
   * Triggers a FedRecover rollback to a previous snapshot.
   * Marks the snapshot as active and publishes a rollback event so
   * the ML workers can reload the previous weights from:
   *   Bucket: dissipate-ml-checkpoints
   *   Key:    weights/{model_name}/{version}/checkpoint.safetensors
   *
   * Called by the Campaign Detection Engine when retraining validation fails,
   * or automatically by FedRecoverMonitor when rollback conditions are met.
   */
  async triggerRollback(snapshotId: string): Promise<void> {
    const snapshot = await this.repo.getSnapshot(snapshotId);
    if (!snapshot) {
      throw new Error(`Snapshot ${snapshotId} not found for rollback`);
    }

    await this.repo.markSnapshotActive(snapshotId);

    await this.amqp.publish(
      'model.events',
      `model.rollback.${snapshot.model_type}`,
      {
        snapshot_id: snapshot.snapshot_id,
        model_type: snapshot.model_type,
        weights_location: snapshot.weights_location,
        rolled_back_at: new Date().toISOString(),
      },
    );
  }
}
