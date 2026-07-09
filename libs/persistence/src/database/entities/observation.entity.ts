/* eslint-disable max-lines -- TypeORM entity with column-per-property decorators; the 200-LOC service rule does not apply to data-only files. */
import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

import {
  OBSERVATION_TYPE_VALUES,
  ObservationType,
  PLATFORM_TYPE_VALUES,
  PlatformType,
  SENTIMENT_LABEL_VALUES,
  SentimentLabel,
  STEGO_TRIAGE_VALUES,
  StegoTriage,
} from './enums';

/**
 * `observations` is a TimescaleDB hypertable partitioned on `observed_at`.
 * The primary key is composite (observation_id, observed_at) because
 * Postgres requires every unique constraint on a hypertable to include the
 * partition key. The hypertable conversion itself is in
 * `infra/db/post-sync.sql` (TimescaleDB lifecycle isn't a TypeORM concept).
 *
 * pgvector columns (`embedding`) and the non-btree indexes (HNSW on
 * embeddings, GIN trigram on text_excerpt) also live in post-sync.sql —
 * TypeORM cannot model the `vector` type or HNSW/GIN access methods.
 */
@Entity({ name: 'observations' })
@Index('uq_observations_platform_post', ['platform', 'platform_post_id', 'observed_at'], {
  unique: true,
})
@Index('idx_obs_platform_author', ['platform', 'platform_author_id', 'observed_at'])
@Index('idx_obs_type_time', ['obs_type', 'observed_at'])
@Index('idx_obs_author_time', ['platform_author_id', 'observed_at'])
export class Observation {
  @PrimaryColumn({ name: 'observation_id', type: 'uuid', default: () => 'uuid_generate_v4()' })
  observation_id: string;

  @PrimaryColumn({ name: 'observed_at', type: 'timestamptz' })
  observed_at: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;

  @Column({
    name: 'platform',
    type: 'enum',
    enum: PLATFORM_TYPE_VALUES,
    enumName: 'platform_type',
  })
  platform: PlatformType;

  @Column({ name: 'platform_post_id', type: 'text' })
  platform_post_id: string;

  @Column({ name: 'platform_author_id', type: 'text' })
  platform_author_id: string;

  @Column({ name: 'first_seen_at', type: 'timestamptz' })
  first_seen_at: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  last_seen_at: Date;

  @Column({
    name: 'obs_type',
    type: 'enum',
    enum: OBSERVATION_TYPE_VALUES,
    enumName: 'observation_type',
  })
  obs_type: ObservationType;

  @Column({ name: 'language', type: 'text', nullable: true })
  language: string | null;

  @Column({ name: 'text_excerpt', type: 'text', nullable: true })
  text_excerpt: string | null;

  @Column({ name: 'text_hash', type: 'text', nullable: true })
  text_hash: string | null;

  @Column({ name: 'text_length', type: 'integer', nullable: true })
  text_length: number | null;

  @Column({ name: 'cc_who', type: 'text', nullable: true })
  cc_who: string | null;

  @Column({ name: 'cc_whom', type: 'text', nullable: true })
  cc_whom: string | null;

  @Column({ name: 'cc_citing', type: 'text', nullable: true })
  cc_citing: string | null;

  @Column({
    name: 'cc_sentiment',
    type: 'enum',
    enum: SENTIMENT_LABEL_VALUES,
    enumName: 'sentiment_label',
    default: 'unknown',
    nullable: true,
  })
  cc_sentiment: SentimentLabel | null;

  @Column({ name: 'cascade_depth', type: 'smallint', default: 0, nullable: true })
  cascade_depth: number | null;

  @Column({ name: 'cascade_root_id', type: 'uuid', nullable: true })
  cascade_root_id: string | null;

  @Column({ name: 'reply_to_id', type: 'text', nullable: true })
  reply_to_id: string | null;

  @Column({ name: 'repost_of_id', type: 'text', nullable: true })
  repost_of_id: string | null;

  @Column({ name: 'likes', type: 'integer', nullable: true })
  likes: number | null;

  @Column({ name: 'reposts', type: 'integer', nullable: true })
  reposts: number | null;

  @Column({ name: 'replies', type: 'integer', nullable: true })
  replies: number | null;

  @Column({ name: 'quotes', type: 'integer', nullable: true })
  quotes: number | null;

  @Column({ name: 'views', type: 'integer', nullable: true })
  views: number | null;

  @Column({ name: 'bookmarks', type: 'integer', nullable: true })
  bookmarks: number | null;

  @Column({ name: 'media_count', type: 'smallint', default: 0, nullable: true })
  media_count: number | null;

  @Column({ name: 'has_url', type: 'boolean', default: false, nullable: true })
  has_url: boolean | null;

  @Column({ name: 'has_media', type: 'boolean', default: false, nullable: true })
  has_media: boolean | null;

  @Column({ name: 'hashtags', type: 'text', array: true, nullable: true })
  hashtags: string[] | null;

  @Column({ name: 'urls', type: 'text', array: true, nullable: true })
  urls: string[] | null;

  @Column({
    name: 'stego_flag',
    type: 'enum',
    enum: STEGO_TRIAGE_VALUES,
    enumName: 'stego_triage',
    default: 'not_checked',
    nullable: true,
  })
  stego_flag: StegoTriage | null;

  @Column({ name: 'stego_score', type: 'real', nullable: true })
  stego_score: number | null;

  @Column({ name: 'stego_checked_at', type: 'timestamptz', nullable: true })
  stego_checked_at: Date | null;

  @Column({ name: 'collector_count', type: 'smallint', default: 1, nullable: true })
  collector_count: number | null;

  @Column({ name: 'first_collector_id', type: 'uuid' })
  first_collector_id: string;

  @Column({ name: 'dp_epsilon', type: 'real' })
  dp_epsilon: number;

  @Column({ name: 'source_app', type: 'text', nullable: true })
  source_app: string | null;

  @Column({ name: 'conversation_id', type: 'text', nullable: true })
  conversation_id: string | null;

  @Column({ name: 'possibly_sensitive', type: 'boolean', nullable: true })
  possibly_sensitive: boolean | null;

  @Column({ name: 'media_keys', type: 'text', array: true, nullable: true })
  media_keys: string[] | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @Column({ name: 'deletion_reason', type: 'text', nullable: true })
  deletion_reason: string | null;

  @Column({ name: 'platform_data', type: 'text', nullable: true })
  platform_data: string | null;

  // ── Cognitive enrichment v2 (53 columns) ──────────────────────────────
  // Populated asynchronously by services/cognitive-enrichment after the
  // observation lands. All nullable — pre-enrichment rows have NULLs and
  // the activity-feed / stats endpoints filter on `narrative_domain IS NOT
  // NULL` to skip un-enriched rows. Keep the column set in lockstep with
  // services/cognitive-enrichment/src/cognitive_worker/persistence.py.

  // Narrative
  @Column({ name: 'narrative_domain', type: 'text', nullable: true })
  narrative_domain: string | null;

  @Column({ name: 'narrative_topic', type: 'text', nullable: true })
  narrative_topic: string | null;

  @Column({ name: 'narrative_category', type: 'text', nullable: true })
  narrative_category: string | null;

  @Column({ name: 'narrative_sub', type: 'text', nullable: true })
  narrative_sub: string | null;

  // Core enrichment
  @Column({ name: 'emotional_valence', type: 'text', nullable: true })
  emotional_valence: string | null;

  @Column({ name: 'tone_labels', type: 'text', array: true, nullable: true })
  tone_labels: string[] | null;

  @Column({ name: 'authenticity_signals', type: 'text', array: true, nullable: true })
  authenticity_signals: string[] | null;

  @Column({ name: 'key_claims', type: 'text', array: true, nullable: true })
  key_claims: string[] | null;

  @Column({ name: 'llm_enriched_at', type: 'timestamptz', nullable: true })
  llm_enriched_at: Date | null;

  @Column({ name: 'llm_provider', type: 'text', nullable: true })
  llm_provider: string | null;

  // Manipulation
  @Column({ name: 'manipulation_tactics', type: 'text', array: true, nullable: true })
  manipulation_tactics: string[] | null;

  @Column({ name: 'scam_indicators', type: 'text', array: true, nullable: true })
  scam_indicators: string[] | null;

  @Column({ name: 'urgency_level', type: 'text', nullable: true })
  urgency_level: string | null;

  // Criminal
  @Column({ name: 'criminal_indicators', type: 'text', array: true, nullable: true })
  criminal_indicators: string[] | null;

  @Column({ name: 'criminal_severity', type: 'text', nullable: true })
  criminal_severity: string | null;

  @Column({ name: 'exploitation_vectors', type: 'text', array: true, nullable: true })
  exploitation_vectors: string[] | null;

  // Covert communication
  @Column({ name: 'covert_communication', type: 'text', array: true, nullable: true })
  covert_communication: string[] | null;

  @Column({ name: 'covert_confidence', type: 'text', nullable: true })
  covert_confidence: string | null;

  // Threat
  @Column({ name: 'threat_level', type: 'text', nullable: true })
  threat_level: string | null;

  @Column({ name: 'harm_type', type: 'text', array: true, nullable: true })
  harm_type: string[] | null;

  // Content
  @Column({ name: 'content_format', type: 'text', nullable: true })
  content_format: string | null;

  @Column({ name: 'media_manipulation', type: 'text', array: true, nullable: true })
  media_manipulation: string[] | null;

  @Column({ name: 'virality_indicators', type: 'text', array: true, nullable: true })
  virality_indicators: string[] | null;

  // Language
  @Column({ name: 'language_quality', type: 'text', nullable: true })
  language_quality: string | null;

  @Column({ name: 'linguistic_markers', type: 'text', array: true, nullable: true })
  linguistic_markers: string[] | null;

  // Targeting
  @Column({ name: 'target_demographic', type: 'text', nullable: true })
  target_demographic: string | null;

  @Column({ name: 'call_to_action', type: 'text', nullable: true })
  call_to_action: string | null;

  @Column({ name: 'target_vulnerability', type: 'text', array: true, nullable: true })
  target_vulnerability: string[] | null;

  // Actor
  @Column({ name: 'threat_actor_type', type: 'text', nullable: true })
  threat_actor_type: string | null;

  @Column({ name: 'actor_sophistication', type: 'text', nullable: true })
  actor_sophistication: string | null;

  @Column({ name: 'actor_motivation', type: 'text', array: true, nullable: true })
  actor_motivation: string[] | null;

  @Column({ name: 'actor_resources', type: 'text', nullable: true })
  actor_resources: string | null;

  // Campaign
  @Column({ name: 'temporal_pattern', type: 'text', nullable: true })
  temporal_pattern: string | null;

  @Column({ name: 'campaign_lifecycle', type: 'text', nullable: true })
  campaign_lifecycle: string | null;

  @Column({ name: 'influence_mechanism', type: 'text', array: true, nullable: true })
  influence_mechanism: string[] | null;

  // OpSec
  @Column({ name: 'opsec_level', type: 'text', nullable: true })
  opsec_level: string | null;

  @Column({ name: 'evasion_tactics', type: 'text', array: true, nullable: true })
  evasion_tactics: string[] | null;

  // Coordination
  @Column({ name: 'coordination_hints', type: 'text', array: true, nullable: true })
  coordination_hints: string[] | null;

  // Credibility
  @Column({ name: 'source_credibility', type: 'text', nullable: true })
  source_credibility: string | null;

  @Column({ name: 'claim_verifiability', type: 'text', nullable: true })
  claim_verifiability: string | null;

  // Author demographics
  @Column({ name: 'author_age_range', type: 'text', nullable: true })
  author_age_range: string | null;

  @Column({ name: 'author_gender_signals', type: 'text', nullable: true })
  author_gender_signals: string | null;

  @Column({ name: 'author_socioeconomic', type: 'text', nullable: true })
  author_socioeconomic: string | null;

  @Column({ name: 'author_education_level', type: 'text', nullable: true })
  author_education_level: string | null;

  @Column({ name: 'cultural_identity_signals', type: 'text', array: true, nullable: true })
  cultural_identity_signals: string[] | null;

  @Column({ name: 'religious_signals', type: 'text', nullable: true })
  religious_signals: string | null;

  @Column({ name: 'geographic_signals', type: 'text', nullable: true })
  geographic_signals: string | null;

  // Subculture
  @Column({ name: 'subculture_indicators', type: 'text', array: true, nullable: true })
  subculture_indicators: string[] | null;

  @Column({ name: 'emoji_coded_signals', type: 'text', array: true, nullable: true })
  emoji_coded_signals: string[] | null;

  @Column({ name: 'radicalization_stage', type: 'text', nullable: true })
  radicalization_stage: string | null;

  // Raw LLM response — preserves signal including non-enum values
  @Column({ name: 'enrichment_raw', type: 'jsonb', nullable: true })
  enrichment_raw: Record<string, unknown> | null;

  // How reliably the model produced this enrichment (call success + defaulted-
  // field ratio), and a flag when most fields fell back to defaults. Let
  // consumers filter low-confidence rows instead of trusting coerced defaults.
  @Column({ name: 'enrichment_confidence', type: 'real', nullable: true })
  enrichment_confidence: number | null;

  @Column({ name: 'enrichment_low_confidence', type: 'boolean', default: false })
  enrichment_low_confidence: boolean;

  // pgvector column — TypeORM 0.3.27+ has native 'vector' type support.
  // The runtime mapping is provided by the `pgvector` npm package.
  // `select: false` keeps 384-dim float arrays out of default reads.
  @Column({ type: 'vector', length: 384, nullable: true, select: false })
  embedding: number[] | null;

  // HNSW + GIN-trigram indexes are NOT decorated here — TypeORM @Index can't
  // pick the access method, and declaring them would trigger spurious DROPs
  // on `migration:generate`. They live in 1700000000400-CreateVectorIndexes
  // and 1700000000500-CreateTrigramIndexes respectively.
}
