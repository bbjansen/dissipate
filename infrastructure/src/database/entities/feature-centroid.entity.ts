import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'feature_centroids' })
@Index('uq_feature_centroids_cluster', ['narrative_cluster'], { unique: true })
export class FeatureCentroid {
  @PrimaryGeneratedColumn('uuid', { name: 'centroid_id' })
  centroid_id: string;

  @Column({ name: 'narrative_cluster', type: 'text', nullable: true })
  narrative_cluster: string | null;

  @Column({ name: 'feature_vector', type: 'real', array: true })
  feature_vector: number[];

  @Column({ name: 'observation_count', type: 'integer', default: 0 })
  observation_count: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
