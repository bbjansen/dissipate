import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Stored embeddings per observation (cognitive-enrichment worker). The
 * vector column uses TypeORM's native pgvector type; the HNSW index that
 * makes similarity search fast is created by a follow-up migration since
 * TypeORM's @Index can't pick the access method.
 */
@Entity({ name: 'embeddings' })
@Index('idx_embeddings_observation', ['observation_id'])
@Index('idx_embeddings_model', ['model_version'])
export class Embedding {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'observation_id', type: 'uuid' })
  observation_id: string;

  @Column({ type: 'vector', length: 384, nullable: true, select: false })
  embedding_vector: number[] | null;

  @Column({ name: 'dp_epsilon', type: 'numeric', precision: 10, scale: 4 })
  dp_epsilon: string;

  @Column({ name: 'model_version', type: 'text' })
  model_version: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
