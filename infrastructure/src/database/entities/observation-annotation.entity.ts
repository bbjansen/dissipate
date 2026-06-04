import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'observation_annotations' })
@Index('idx_annotations_observation', ['observation_id', 'created_at'])
@Index('idx_annotations_campaign', ['campaign_id'])
@Index('idx_annotations_author', ['author_id'])
@Index('idx_annotations_tag', ['tag'])
export class ObservationAnnotation {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'observation_id', type: 'uuid' })
  observation_id: string;

  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaign_id: string | null;

  @Column({ name: 'author_id', type: 'uuid' })
  author_id: string;

  @Column({ name: 'author_role', type: 'text' })
  author_role: string;

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'tag', type: 'text', nullable: true })
  tag: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
