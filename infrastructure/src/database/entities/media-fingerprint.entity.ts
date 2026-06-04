import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Perceptual + CLIP fingerprints for media attached to observations.
 * Written by services/clip-embeddings; deleted by the api's deletion
 * cascade. HNSW index on `clip_embedding` lives in a follow-up migration.
 */
@Entity({ name: 'media_fingerprints' })
@Index('idx_media_fp_observation', ['observation_id'])
export class MediaFingerprint {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'observation_id', type: 'uuid' })
  observation_id: string;

  @Column({ name: 'media_url', type: 'text', nullable: true })
  media_url: string | null;

  @Column({ name: 'p_hash', type: 'text', nullable: true })
  p_hash: string | null;

  @Column({ type: 'vector', length: 512, nullable: true, select: false })
  clip_embedding: number[] | null;

  @Column({ name: 'media_type', type: 'text' })
  media_type: string;

  @Column({ name: 'fingerprinted_at', type: 'timestamptz', default: () => 'now()' })
  fingerprinted_at: Date;
}
