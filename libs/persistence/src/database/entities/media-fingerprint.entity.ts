import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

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

  // Perceptual hashes written by clip-embeddings (distinct from `p_hash`).
  // Previously ALTER-added at runtime; now migration-owned.
  @Column({ name: 'phash', type: 'text', nullable: true })
  phash: string | null;

  @Column({ name: 'dhash', type: 'text', nullable: true })
  dhash: string | null;

  @Column({ name: 'ahash', type: 'text', nullable: true })
  ahash: string | null;

  @Column({ name: 'whash', type: 'text', nullable: true })
  whash: string | null;

  // Steganalysis results written by the steganalysis worker.
  @Column({ name: 'stego_model', type: 'text', nullable: true })
  stego_model: string | null;

  @Column({ name: 'stego_confidence', type: 'real', nullable: true })
  stego_confidence: number | null;

  @Column({ name: 'stego_detected_at', type: 'timestamptz', nullable: true })
  stego_detected_at: Date | null;

  @Column({ name: 'stego_metadata', type: 'jsonb', nullable: true })
  stego_metadata: unknown;
}
