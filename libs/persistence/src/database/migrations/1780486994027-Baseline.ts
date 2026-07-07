/* eslint-disable max-lines -- TypeORM baseline migration with embedded SQL; data-only file, the service-LOC rule does not apply. */
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Baseline1780486994027 implements MigrationInterface {
  name = 'Baseline1780486994027';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."platform_type" AS ENUM('x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok', 'bluesky', 'telegram', 'youtube', 'mastodon', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `CREATE TABLE "accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "platform_author_id" text NOT NULL, "platform" "public"."platform_type" NOT NULL, "first_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL, "observation_count" integer NOT NULL DEFAULT '0', "trust_score_current" numeric(5,4), "automation_score" real, "coordination_score" real, "posting_regularity" real, "avg_post_interval_s" integer, "burst_score" real, "entropy" real, "cascade_depth_avg" real, "cascade_speed_avg" real, "freshness_score" real, "overlap_score" real, "last_active_at" TIMESTAMP WITH TIME ZONE, "last_scored_at" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, "deletion_reason" text, "profile_embedding" vector(128), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_12d1636b06d9e885f833a5a14fb" UNIQUE ("platform_author_id"), CONSTRAINT "PK_5a7a02c20412299d198e097a8fe" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_accounts_trust_score" ON "accounts" ("trust_score_current") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_accounts_last_seen" ON "accounts" ("last_seen_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_accounts_platform_author" ON "accounts" ("platform", "platform_author_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "account_score_snapshots" ("id" BIGSERIAL NOT NULL, "platform_author_id" text NOT NULL, "automation_score" real NOT NULL, "coordination_score" real NOT NULL, "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_591155235c2a98294ba59b747b0" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_score_snapshots_author" ON "account_score_snapshots" ("platform_author_id", "computed_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "alerts" ("alert_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" text NOT NULL, "severity" text NOT NULL, "title" text NOT NULL, "body" text, "account_id" text, "campaign_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "acknowledged_at" TIMESTAMP WITH TIME ZONE, "acknowledged_by" uuid, "dismissed_at" TIMESTAMP WITH TIME ZONE, "dismissed_by" uuid, CONSTRAINT "PK_b58263d5bb1ef9464b2cf8da9e5" PRIMARY KEY ("alert_id"))`
    );
    await queryRunner.query(`CREATE INDEX "idx_alerts_created" ON "alerts" ("created_at") `);
    await queryRunner.query(`CREATE INDEX "idx_alerts_type" ON "alerts" ("type", "created_at") `);
    await queryRunner.query(
      `CREATE INDEX "idx_alerts_severity" ON "alerts" ("severity", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "audit_log" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "actor_id" text NOT NULL, "actor_email" text, "actor_role" text NOT NULL DEFAULT 'system', "action" text NOT NULL, "resource_type" text, "resource_id" text, "details" jsonb NOT NULL DEFAULT '{}'::jsonb, "ip_address" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_07fefa57f7f5ab8fc3f52b3ed0b" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_log_created_at" ON "audit_log" ("created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_log_resource_type" ON "audit_log" ("resource_type") `
    );
    await queryRunner.query(`CREATE INDEX "idx_audit_log_action_type" ON "audit_log" ("action") `);
    await queryRunner.query(`CREATE INDEX "idx_audit_log_actor_id" ON "audit_log" ("actor_id") `);
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."campaign_status" AS ENUM('candidate', 'detected', 'under_review', 'confirmed', 'disputed', 'superseded', 'retracted', 'archived'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."platform_type" AS ENUM('x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok', 'bluesky', 'telegram', 'youtube', 'mastodon', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."edge_type" AS ENUM('replies_to', 'reposts', 'quotes', 'mentions', 'co_posts_text', 'co_posts_url', 'co_posts_hashtag', 'co_posts_media', 'co_replies_target', 'co_timing', 'follows', 'identity_match', 'amplifies', 'semantic_similarity', 'image_similarity'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `CREATE TABLE "campaigns" ("campaign_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" text, "slug" text, "status" "public"."campaign_status" NOT NULL DEFAULT 'detected', "first_activity_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_activity_at" TIMESTAMP WITH TIME ZONE NOT NULL, "peak_activity_at" TIMESTAMP WITH TIME ZONE, "duration_hours" real, "account_count" integer NOT NULL DEFAULT '0', "observation_count" integer NOT NULL DEFAULT '0', "edge_count" integer NOT NULL DEFAULT '0', "platform_count" smallint NOT NULL DEFAULT '1', "platforms" "public"."platform_type" array NOT NULL DEFAULT '{}', "primary_narratives" text array, "primary_hashtags" text array, "primary_urls" text array, "target_entities" text array, "languages" text array, "coordination_types" "public"."edge_type" array NOT NULL DEFAULT '{}', "signal_flags" jsonb NOT NULL DEFAULT '[]'::jsonb, "mean_time_delta_s" real, "coordination_score" real NOT NULL DEFAULT '0', "confidence_structural" real, "confidence_temporal" real, "confidence_content" real, "confidence_behavioral" real, "supersedes_id" uuid, "superseded_by_id" uuid, "merge_source_ids" uuid array, "detected_by" text NOT NULL DEFAULT 'system', "confirmed_by" text, "confirmed_at" TIMESTAMP WITH TIME ZONE, "review_notes" text, "public_summary" text, "published_at" TIMESTAMP WITH TIME ZONE, "report_url" text, "metadata" text, CONSTRAINT "UQ_a0d1755d181035fa13ffb643072" UNIQUE ("slug"), CONSTRAINT "PK_60ee2b4f0cdf0dc22c52ea1ac96" PRIMARY KEY ("campaign_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaigns_time_range" ON "campaigns" ("first_activity_at", "last_activity_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaigns_score" ON "campaigns" ("coordination_score") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaigns_status" ON "campaigns" ("status", "last_activity_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "campaign_analysis" ("analysis_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "campaign_id" uuid, "account_id" text, "trigger_type" text NOT NULL, "model_used" text NOT NULL, "narrative_summary" text, "threat_actor_profile" jsonb NOT NULL DEFAULT '{}'::jsonb, "tactics_techniques" text array NOT NULL DEFAULT '{}', "target_analysis" jsonb NOT NULL DEFAULT '{}'::jsonb, "recommended_actions" text array NOT NULL DEFAULT '{}', "confidence_level" text NOT NULL DEFAULT 'low', "raw_llm_response" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ce357136a14e33dc33769291326" PRIMARY KEY ("analysis_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaign_analysis_created" ON "campaign_analysis" ("created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaign_analysis_campaign" ON "campaign_analysis" ("campaign_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "campaign_audit_log" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "campaign_id" uuid NOT NULL, "action" text NOT NULL, "actor_id" uuid, "actor_role" text, "details" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_08afdd68fcf894d7df914605670" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_log_actor" ON "campaign_audit_log" ("actor_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_log_action" ON "campaign_audit_log" ("action") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_log_campaign" ON "campaign_audit_log" ("campaign_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "campaign_entities" ("campaign_id" uuid NOT NULL, "entity_id" uuid NOT NULL, "role" text, "mention_count" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_4470a08d72ab156e1f26dffda3a" PRIMARY KEY ("campaign_id", "entity_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaign_entities_campaign" ON "campaign_entities" ("campaign_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campaign_entities_entity" ON "campaign_entities" ("entity_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "campaign_observations" ("campaign_id" uuid NOT NULL, "observation_id" uuid NOT NULL, "added_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "collector_id" text, "trust_weight" real, "layer1_flags" text array NOT NULL DEFAULT '{}', CONSTRAINT "PK_3ed6ec3a0cce5d0028361d2664b" PRIMARY KEY ("campaign_id", "observation_id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "collectors" ("collector_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "api_key_lookup_hash" text NOT NULL, "display_name" text, "trust_tier" text NOT NULL DEFAULT 'unverified', "trust_score" real NOT NULL DEFAULT '0.5', "trust_updated_at" TIMESTAMP WITH TIME ZONE, "total_submissions" integer NOT NULL DEFAULT '0', "accepted_submissions" integer NOT NULL DEFAULT '0', "rejected_submissions" integer NOT NULL DEFAULT '0', "unique_observations" integer NOT NULL DEFAULT '0', "acceptance_rate" real NOT NULL DEFAULT '0.5', "consistency_score" real NOT NULL DEFAULT '0.5', "freshness_score" real NOT NULL DEFAULT '0.5', "overlap_score" real NOT NULL DEFAULT '0', "extension_version" text, "last_active_at" TIMESTAMP WITH TIME ZONE, "active" boolean NOT NULL DEFAULT true, "deleted_at" TIMESTAMP WITH TIME ZONE, "deletion_reason" text, "consecutive_anomalies" integer NOT NULL DEFAULT '0', "days_below_threshold" integer NOT NULL DEFAULT '0', "regulatory_hold" boolean NOT NULL DEFAULT false, "dp_epsilon_daily_cap" numeric(14,6), CONSTRAINT "UQ_66aab6d8427c0af1b1d45928511" UNIQUE ("api_key_lookup_hash"), CONSTRAINT "PK_2f1353a1329a398fcb9e7eadccd" PRIMARY KEY ("collector_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_collectors_active" ON "collectors" ("last_active_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_collectors_trust" ON "collectors" ("trust_tier", "trust_score") `
    );
    await queryRunner.query(
      `CREATE TABLE "community_users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "x_user_id" text NOT NULL, "x_handle" text NOT NULL, "x_display_name" text, "x_avatar_url" text, "x_banner_url" text, "x_bio" text, "x_location" text, "x_website_url" text, "x_verified" boolean, "x_account_type" text, "x_pinned_tweet_id" text, "x_followers_count" integer, "x_following_count" integer, "x_tweet_count" integer, "x_listed_count" integer, "x_likes_count" integer, "x_account_created_at" TIMESTAMP WITH TIME ZONE, "x_profile_synced_at" TIMESTAMP WITH TIME ZONE, "x_tokens_encrypted" text NOT NULL, "role" text NOT NULL DEFAULT 'community', "collector_id" uuid, "collector_tier" smallint NOT NULL DEFAULT '0', "token_balance" integer NOT NULL DEFAULT '0', "preferences" jsonb NOT NULL DEFAULT '{}'::jsonb, "tweet_sync_cursor" text, "tweet_backfill_cursor" text, "tweet_backfill_complete" boolean NOT NULL DEFAULT false, "tweet_last_synced_at" TIMESTAMP WITH TIME ZONE, "tweet_sync_error" text, "graph_last_synced_at" TIMESTAMP WITH TIME ZONE, "graph_sync_error" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_885961d2ff9474955a4eb460f6b" UNIQUE ("x_user_id"), CONSTRAINT "PK_b419c4daa415df4cd6954f8b362" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_community_users_collector_tier" ON "community_users" ("collector_tier") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_community_users_x_handle" ON "community_users" ("x_handle") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_community_users_x_user_id" ON "community_users" ("x_user_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "dashboard_users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" text NOT NULL, "password_hash" text NOT NULL, "role" text NOT NULL DEFAULT 'analyst', "display_name" text, "trust_score_band" text DEFAULT 'C', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_b4a03b68226a75355db8a2a4037" UNIQUE ("email"), CONSTRAINT "PK_a34bdf209c625b674f61a9a60dc" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_dashboard_users_role" ON "dashboard_users" ("role") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_dashboard_users_email" ON "dashboard_users" ("email") `
    );
    await queryRunner.query(
      `CREATE TABLE "deletion_audits" ("deletion_audit_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "requested_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "completed_at" TIMESTAMP WITH TIME ZONE, "collector_id" uuid NOT NULL, "reason" text, "immediate" boolean NOT NULL DEFAULT false, "regulatory_hold" boolean NOT NULL DEFAULT false, "observations_soft_deleted" integer NOT NULL DEFAULT '0', "observations_hard_deleted" integer NOT NULL DEFAULT '0', "events_tombstoned" integer NOT NULL DEFAULT '0', "affected_campaigns" text array NOT NULL DEFAULT '{}', "status" text NOT NULL DEFAULT 'pending', "operator_notes" text, CONSTRAINT "PK_92d8b5b1036bbc534093635eca1" PRIMARY KEY ("deletion_audit_id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "dp_epsilon_ledger" ("collector_id" uuid NOT NULL, "day" date NOT NULL, "epsilon_spent" numeric(14,6) NOT NULL DEFAULT '0', "epsilon_cap" numeric(14,6), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d50e6bde09d93333dd71effcae6" PRIMARY KEY ("collector_id", "day"))`
    );
    await queryRunner.query(`CREATE INDEX "idx_dp_ledger_day" ON "dp_epsilon_ledger" ("day") `);
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."platform_type" AS ENUM('x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok', 'bluesky', 'telegram', 'youtube', 'mastodon', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."edge_type" AS ENUM('replies_to', 'reposts', 'quotes', 'mentions', 'co_posts_text', 'co_posts_url', 'co_posts_hashtag', 'co_posts_media', 'co_replies_target', 'co_timing', 'follows', 'identity_match', 'amplifies', 'semantic_similarity', 'image_similarity'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `CREATE TABLE "edges" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "source_platform_author_id" text NOT NULL, "target_platform_author_id" text NOT NULL, "platform" "public"."platform_type" NOT NULL, "edge_type" "public"."edge_type" NOT NULL, "weight" numeric(8,6) NOT NULL, "window_start" TIMESTAMP WITH TIME ZONE NOT NULL, "window_end" TIMESTAMP WITH TIME ZONE NOT NULL, "ccm_score" real, "campaign_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_46bb3dd9779f5e6d0d2200cc1b0" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_edges_window" ON "edges" ("window_start", "window_end") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_edges_type" ON "edges" ("edge_type", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_edges_target" ON "edges" ("target_platform_author_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_edges_source" ON "edges" ("source_platform_author_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "entity_mentions" ("entity_mention_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "entity_id" uuid NOT NULL, "observation_id" uuid NOT NULL, "mention_type" text, "confidence" real, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4d5f7e51fa62292118d6732c2e4" PRIMARY KEY ("entity_mention_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_entity_mentions_observation" ON "entity_mentions" ("observation_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_entity_mentions_entity" ON "entity_mentions" ("entity_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "entities" ("entity_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "entity_type" text NOT NULL, "name" text NOT NULL, "normalized" text, "aliases" text array, "first_seen_at" TIMESTAMP WITH TIME ZONE, "last_seen_at" TIMESTAMP WITH TIME ZONE, "mention_count" integer NOT NULL DEFAULT '0', "metadata" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_37bdfa54ed019378089c4da9697" PRIMARY KEY ("entity_id"))`
    );
    await queryRunner.query(`CREATE INDEX "idx_entities_normalized" ON "entities" ("normalized") `);
    await queryRunner.query(
      `CREATE INDEX "idx_entities_mention_count" ON "entities" ("mention_count") `
    );
    await queryRunner.query(`CREATE INDEX "idx_entities_type" ON "entities" ("entity_type") `);
    await queryRunner.query(
      `CREATE TABLE "events_log" ("event_id" uuid NOT NULL DEFAULT gen_random_uuid(), "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "collector_id" uuid NOT NULL, "platform" text NOT NULL, "platform_post_id" text NOT NULL, "event_type" text NOT NULL, "payload_hash" text NOT NULL, "payload_size" integer NOT NULL, "deduplicated" boolean NOT NULL DEFAULT false, "observation_id" uuid, "processing_ms" integer, "collector_overlap" smallint NOT NULL DEFAULT '0', "raw_payload" jsonb, CONSTRAINT "PK_c2f5a4426cfe960fb886bf4a278" PRIMARY KEY ("event_id", "received_at"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_events_collector" ON "events_log" ("collector_id", "received_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "feature_centroids" ("centroid_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "narrative_cluster" text, "feature_vector" real array NOT NULL, "observation_count" integer NOT NULL DEFAULT '0', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6379257a66dbbd627cbdb6ef797" PRIMARY KEY ("centroid_id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_feature_centroids_cluster" ON "feature_centroids" ("narrative_cluster") `
    );
    await queryRunner.query(
      `CREATE TABLE "generated_reports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "schedule_id" uuid, "template" text NOT NULL, "title" text NOT NULL, "html_content" text NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, "generated_by" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3875618b27e8f2d438168399374" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_generated_reports_created" ON "generated_reports" ("created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_generated_reports_template" ON "generated_reports" ("template") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_generated_reports_schedule" ON "generated_reports" ("schedule_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "guardian_votes" ("vote_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "campaign_id" uuid NOT NULL, "transition_type" text NOT NULL, "guardian_id" text NOT NULL, "vote" text NOT NULL, "reasoning_note" text, "bridging_score" real, "recusal_status" text NOT NULL DEFAULT 'active', "diversity_met" boolean, "escalated" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_bc5695c54b3d2b1da2c72ab879b" PRIMARY KEY ("vote_id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_guardian_vote" ON "guardian_votes" ("campaign_id", "transition_type", "guardian_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_votes_transition" ON "guardian_votes" ("campaign_id", "transition_type") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_votes_by_guardian" ON "guardian_votes" ("guardian_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_votes_by_campaign" ON "guardian_votes" ("campaign_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "embeddings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "observation_id" uuid NOT NULL, "embedding_vector" vector(384), "dp_epsilon" numeric(10,4) NOT NULL, "model_version" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_19b6b451e1ef345884caca1f544" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_embeddings_model" ON "embeddings" ("model_version") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_embeddings_observation" ON "embeddings" ("observation_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "layout_profiles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid, "name" text NOT NULL, "page" text NOT NULL, "layout_type" text NOT NULL DEFAULT 'grid', "layout_data" jsonb NOT NULL DEFAULT '{}'::jsonb, "is_default" boolean NOT NULL DEFAULT false, "is_shared" boolean NOT NULL DEFAULT false, "role_default" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a1455d1eed7f6c4dfbc413743dd" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_layout_profiles_role" ON "layout_profiles" ("role_default") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_layout_profiles_user_page" ON "layout_profiles" ("user_id", "page") `
    );
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        'dissipate_dev',
        'public',
        'llm_calls',
        'GENERATED_COLUMN',
        'total_tokens',
        'input_tokens + output_tokens',
      ]
    );
    await queryRunner.query(
      `CREATE TABLE "llm_calls" ("call_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "observation_id" uuid, "campaign_id" uuid, "service" text NOT NULL, "tier" text NOT NULL, "provider" text NOT NULL, "model" text NOT NULL, "input_tokens" integer NOT NULL DEFAULT '0', "output_tokens" integer NOT NULL DEFAULT '0', "total_tokens" integer GENERATED ALWAYS AS (input_tokens + output_tokens) STORED NOT NULL, "latency_ms" integer NOT NULL DEFAULT '0', "cache_hit" boolean NOT NULL DEFAULT false, "success" boolean NOT NULL DEFAULT true, "error" text, "real_cost_usd" numeric(10,6) NOT NULL DEFAULT '0', "imputed_cost_usd" numeric(10,6) NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_79d97c523dce22dabdb084a2696" PRIMARY KEY ("call_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_llm_calls_obs" ON "llm_calls" ("observation_id") WHERE "observation_id" IS NOT NULL`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_llm_calls_provider" ON "llm_calls" ("provider", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_llm_calls_service" ON "llm_calls" ("service", "created_at") `
    );
    await queryRunner.query(`CREATE INDEX "idx_llm_calls_created" ON "llm_calls" ("created_at") `);
    await queryRunner.query(
      `CREATE TABLE "media_fingerprints" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "observation_id" uuid NOT NULL, "media_url" text, "p_hash" text, "clip_embedding" vector(512), "media_type" text NOT NULL, "fingerprinted_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_90f1862446c626abeb6fad8a0f9" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_media_fp_observation" ON "media_fingerprints" ("observation_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "model_snapshots" ("snapshot_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "model_type" text NOT NULL, "checkpoint_at" TIMESTAMP WITH TIME ZONE NOT NULL, "weights_location" text NOT NULL, "validation_f1" real NOT NULL, "is_active" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_df4bd10f914d342c85b7289c689" PRIMARY KEY ("snapshot_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_model_snapshots_active" ON "model_snapshots" ("model_type", "is_active") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_model_snapshots_model_type" ON "model_snapshots" ("model_type") `
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."platform_type" AS ENUM('x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok', 'bluesky', 'telegram', 'youtube', 'mastodon', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."observation_type" AS ENUM('post', 'reply', 'repost', 'quote', 'comment', 'media', 'thread', 'poll', 'live', 'story', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."sentiment_label" AS ENUM('positive', 'negative', 'neutral', 'mixed', 'unknown'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."stego_triage" AS ENUM('not_checked', 'clean', 'suspicious', 'confirmed_payload', 'false_positive'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `CREATE TABLE "observations" ("observation_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "observed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "platform" "public"."platform_type" NOT NULL, "platform_post_id" text NOT NULL, "platform_author_id" text NOT NULL, "first_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL, "obs_type" "public"."observation_type" NOT NULL, "language" text, "text_excerpt" text, "text_hash" text, "text_length" integer, "cc_who" text, "cc_whom" text, "cc_citing" text, "cc_sentiment" "public"."sentiment_label" DEFAULT 'unknown', "cascade_depth" smallint DEFAULT '0', "cascade_root_id" uuid, "reply_to_id" text, "repost_of_id" text, "likes" integer, "reposts" integer, "replies" integer, "quotes" integer, "views" integer, "bookmarks" integer, "media_count" smallint DEFAULT '0', "has_url" boolean DEFAULT false, "has_media" boolean DEFAULT false, "hashtags" text array, "urls" text array, "stego_flag" "public"."stego_triage" DEFAULT 'not_checked', "stego_score" real, "stego_checked_at" TIMESTAMP WITH TIME ZONE, "collector_count" smallint DEFAULT '1', "first_collector_id" uuid NOT NULL, "dp_epsilon" real NOT NULL, "source_app" text, "conversation_id" text, "possibly_sensitive" boolean, "media_keys" text array, "deleted_at" TIMESTAMP WITH TIME ZONE, "deletion_reason" text, "platform_data" text, "narrative_domain" text, "narrative_topic" text, "narrative_category" text, "narrative_sub" text, "emotional_valence" text, "tone_labels" text array, "authenticity_signals" text array, "key_claims" text array, "llm_enriched_at" TIMESTAMP WITH TIME ZONE, "llm_provider" text, "manipulation_tactics" text array, "scam_indicators" text array, "urgency_level" text, "criminal_indicators" text array, "criminal_severity" text, "exploitation_vectors" text array, "covert_communication" text array, "covert_confidence" text, "threat_level" text, "harm_type" text array, "content_format" text, "media_manipulation" text array, "virality_indicators" text array, "language_quality" text, "linguistic_markers" text array, "target_demographic" text, "call_to_action" text, "target_vulnerability" text array, "threat_actor_type" text, "actor_sophistication" text, "actor_motivation" text array, "actor_resources" text, "temporal_pattern" text, "campaign_lifecycle" text, "influence_mechanism" text array, "opsec_level" text, "evasion_tactics" text array, "coordination_hints" text array, "source_credibility" text, "claim_verifiability" text, "author_age_range" text, "author_gender_signals" text, "author_socioeconomic" text, "author_education_level" text, "cultural_identity_signals" text array, "religious_signals" text, "geographic_signals" text, "subculture_indicators" text array, "emoji_coded_signals" text array, "radicalization_stage" text, "enrichment_raw" jsonb, "embedding" vector(384), CONSTRAINT "PK_8774fa1054ad69ef151acb160b4" PRIMARY KEY ("observation_id", "observed_at"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_obs_author_time" ON "observations" ("platform_author_id", "observed_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_obs_type_time" ON "observations" ("obs_type", "observed_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_obs_platform_author" ON "observations" ("platform", "platform_author_id", "observed_at") `
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_observations_platform_post" ON "observations" ("platform", "platform_post_id", "observed_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "observation_annotations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "observation_id" uuid NOT NULL, "campaign_id" uuid, "author_id" uuid NOT NULL, "author_role" text NOT NULL, "content" text NOT NULL, "tag" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f30f58cdda56e05deb14e523b9f" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_annotations_tag" ON "observation_annotations" ("tag") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_annotations_author" ON "observation_annotations" ("author_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_annotations_campaign" ON "observation_annotations" ("campaign_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_annotations_observation" ON "observation_annotations" ("observation_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "outbox" ("outbox_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "exchange" text NOT NULL, "routing_key" text NOT NULL, "payload" jsonb NOT NULL, "published_at" TIMESTAMP WITH TIME ZONE, "attempts" integer NOT NULL DEFAULT '0', "last_error" text, CONSTRAINT "PK_911f98cca5fb393a4096f6549d7" PRIMARY KEY ("outbox_id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "push_notification_log" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "alert_type" text NOT NULL, "entity_id" text, "severity" text NOT NULL, "channel" text NOT NULL, "status" text NOT NULL DEFAULT 'pending', "delivered_at" TIMESTAMP WITH TIME ZONE, "clicked_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_657f89b223f8aaa5d85c7cd917d" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_push_log_alert_type" ON "push_notification_log" ("alert_type", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_push_log_status" ON "push_notification_log" ("status", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_push_log_user" ON "push_notification_log" ("user_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "radar_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "watchlist_item_id" uuid, "alert_type" text NOT NULL, "severity" text NOT NULL, "title" text NOT NULL, "body" text NOT NULL, "detection_data" jsonb NOT NULL DEFAULT '{}'::jsonb, "channel" text, "delivered_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cb739231f50c84b3ce0f08fd06e" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_radar_events_watchlist_item" ON "radar_events" ("watchlist_item_id") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_radar_events_user_created" ON "radar_events" ("user_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "radar_watchlists" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "item_type" text NOT NULL, "item_value" text NOT NULL, "label" text, "enabled" boolean NOT NULL DEFAULT true, "min_severity" text NOT NULL DEFAULT 'medium', "track_sentiment" boolean NOT NULL DEFAULT false, "volume_threshold" real DEFAULT '3', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_01ebc2c5d92b353641aaef207b1" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_radar_watchlists_user_item_unique" ON "radar_watchlists" ("user_id", "item_type", "item_value") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_radar_watchlists_item_lookup" ON "radar_watchlists" ("item_type", "item_value") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_radar_watchlists_user" ON "radar_watchlists" ("user_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "report_schedules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" text NOT NULL, "template" text NOT NULL, "schedule" text NOT NULL, "enabled" boolean DEFAULT true, "last_run_at" TIMESTAMP WITH TIME ZONE, "next_run_at" TIMESTAMP WITH TIME ZONE, "created_by" uuid, "filters" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_603f9cdaaf4c1193d7399c1e79c" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_report_schedules_enabled" ON "report_schedules" ("enabled", "next_run_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_report_schedules_template" ON "report_schedules" ("template") `
    );
    await queryRunner.query(
      `CREATE TABLE "selector_configs" ("config_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "platform" text NOT NULL, "version" integer NOT NULL DEFAULT '1', "selectors" jsonb NOT NULL, "published_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3ebc9e47d62ea4927dc09e3d6db" PRIMARY KEY ("config_id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_selector_configs_platform_version" ON "selector_configs" ("platform", "version") `
    );
    await queryRunner.query(
      `CREATE TABLE "shield_audit_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "post_id_hash" text NOT NULL, "rule_id" text NOT NULL, "rule_type" text NOT NULL, "action" text NOT NULL, "matched_value" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0fff14eb0e057b935d1fabfcd57" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_shield_audit_created_at" ON "shield_audit_events" ("created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_shield_audit_rule_type" ON "shield_audit_events" ("rule_type", "created_at") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_shield_audit_user_created" ON "shield_audit_events" ("user_id", "created_at") `
    );
    await queryRunner.query(
      `CREATE TABLE "trust_score_history" ("history_id" uuid NOT NULL DEFAULT uuid_generate_v4(), "collector_id" uuid NOT NULL, "trust_signal" real NOT NULL, "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0acd42340904d7ff5381b7a06bb" PRIMARY KEY ("history_id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trust_history_collector" ON "trust_score_history" ("collector_id", "computed_at") `
    );
    await queryRunner.query(
      `DO $$ BEGIN CREATE TYPE "public"."platform_type" AS ENUM('x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok', 'bluesky', 'telegram', 'youtube', 'mastodon', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`
    );
    await queryRunner.query(
      `CREATE TABLE "user_graph" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "platform" "public"."platform_type" NOT NULL, "target_author_id" text NOT NULL, "target_screen_name" text, "target_followers" integer, "target_following" integer, "target_created_at" TIMESTAMP WITH TIME ZONE, "relationship" text NOT NULL, "discovered_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "hop_depth" smallint NOT NULL DEFAULT '0', "source" text NOT NULL DEFAULT 'graph_sync', CONSTRAINT "PK_545fe459e015e3de070234a7d1f" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_graph_user_rel" ON "user_graph" ("user_id", "relationship") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_graph_target_author" ON "user_graph" ("target_author_id") `
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_graph_user_target" ON "user_graph" ("user_id", "target_author_id") `
    );
    await queryRunner.query(
      `CREATE TABLE "user_subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "endpoint" text NOT NULL, "p256dh" text NOT NULL, "auth" text NOT NULL, "channel" text NOT NULL DEFAULT 'web_push', "categories" jsonb NOT NULL DEFAULT '{}'::jsonb, "severity_floor" text NOT NULL DEFAULT 'medium', "digest_enabled" boolean NOT NULL DEFAULT true, "digest_interval" integer NOT NULL DEFAULT '300', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expires_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_9e928b0954e51705ab44988812c" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_subscriptions_endpoint" ON "user_subscriptions" ("endpoint") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_subscriptions_channel" ON "user_subscriptions" ("channel") `
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_subscriptions_user" ON "user_subscriptions" ("user_id") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."idx_user_subscriptions_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_subscriptions_channel"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_subscriptions_endpoint"`);
    await queryRunner.query(`DROP TABLE "user_subscriptions"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_graph_user_target"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_graph_target_author"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_graph_user_rel"`);
    await queryRunner.query(`DROP TABLE "user_graph"`);
    await queryRunner.query(`DROP TYPE "public"."platform_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_trust_history_collector"`);
    await queryRunner.query(`DROP TABLE "trust_score_history"`);
    await queryRunner.query(`DROP INDEX "public"."idx_shield_audit_user_created"`);
    await queryRunner.query(`DROP INDEX "public"."idx_shield_audit_rule_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_shield_audit_created_at"`);
    await queryRunner.query(`DROP TABLE "shield_audit_events"`);
    await queryRunner.query(`DROP INDEX "public"."uq_selector_configs_platform_version"`);
    await queryRunner.query(`DROP TABLE "selector_configs"`);
    await queryRunner.query(`DROP INDEX "public"."idx_report_schedules_template"`);
    await queryRunner.query(`DROP INDEX "public"."idx_report_schedules_enabled"`);
    await queryRunner.query(`DROP TABLE "report_schedules"`);
    await queryRunner.query(`DROP INDEX "public"."idx_radar_watchlists_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_radar_watchlists_item_lookup"`);
    await queryRunner.query(`DROP INDEX "public"."idx_radar_watchlists_user_item_unique"`);
    await queryRunner.query(`DROP TABLE "radar_watchlists"`);
    await queryRunner.query(`DROP INDEX "public"."idx_radar_events_user_created"`);
    await queryRunner.query(`DROP INDEX "public"."idx_radar_events_watchlist_item"`);
    await queryRunner.query(`DROP TABLE "radar_events"`);
    await queryRunner.query(`DROP INDEX "public"."idx_push_log_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_push_log_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_push_log_alert_type"`);
    await queryRunner.query(`DROP TABLE "push_notification_log"`);
    await queryRunner.query(`DROP TABLE "outbox"`);
    await queryRunner.query(`DROP INDEX "public"."idx_annotations_observation"`);
    await queryRunner.query(`DROP INDEX "public"."idx_annotations_campaign"`);
    await queryRunner.query(`DROP INDEX "public"."idx_annotations_author"`);
    await queryRunner.query(`DROP INDEX "public"."idx_annotations_tag"`);
    await queryRunner.query(`DROP TABLE "observation_annotations"`);
    await queryRunner.query(`DROP INDEX "public"."uq_observations_platform_post"`);
    await queryRunner.query(`DROP INDEX "public"."idx_obs_platform_author"`);
    await queryRunner.query(`DROP INDEX "public"."idx_obs_type_time"`);
    await queryRunner.query(`DROP INDEX "public"."idx_obs_author_time"`);
    await queryRunner.query(`DROP TABLE "observations"`);
    await queryRunner.query(`DROP TYPE "public"."stego_triage"`);
    await queryRunner.query(`DROP TYPE "public"."sentiment_label"`);
    await queryRunner.query(`DROP TYPE "public"."observation_type"`);
    await queryRunner.query(`DROP TYPE "public"."platform_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_model_snapshots_model_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_model_snapshots_active"`);
    await queryRunner.query(`DROP TABLE "model_snapshots"`);
    await queryRunner.query(`DROP INDEX "public"."idx_media_fp_observation"`);
    await queryRunner.query(`DROP TABLE "media_fingerprints"`);
    await queryRunner.query(`DROP INDEX "public"."idx_llm_calls_created"`);
    await queryRunner.query(`DROP INDEX "public"."idx_llm_calls_service"`);
    await queryRunner.query(`DROP INDEX "public"."idx_llm_calls_provider"`);
    await queryRunner.query(`DROP INDEX "public"."idx_llm_calls_obs"`);
    await queryRunner.query(`DROP TABLE "llm_calls"`);
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "database" = $3 AND "schema" = $4 AND "table" = $5`,
      ['GENERATED_COLUMN', 'total_tokens', 'dissipate_dev', 'public', 'llm_calls']
    );
    await queryRunner.query(`DROP INDEX "public"."idx_layout_profiles_user_page"`);
    await queryRunner.query(`DROP INDEX "public"."idx_layout_profiles_role"`);
    await queryRunner.query(`DROP TABLE "layout_profiles"`);
    await queryRunner.query(`DROP INDEX "public"."idx_embeddings_observation"`);
    await queryRunner.query(`DROP INDEX "public"."idx_embeddings_model"`);
    await queryRunner.query(`DROP TABLE "embeddings"`);
    await queryRunner.query(`DROP INDEX "public"."idx_votes_by_campaign"`);
    await queryRunner.query(`DROP INDEX "public"."idx_votes_by_guardian"`);
    await queryRunner.query(`DROP INDEX "public"."idx_votes_transition"`);
    await queryRunner.query(`DROP INDEX "public"."uq_guardian_vote"`);
    await queryRunner.query(`DROP TABLE "guardian_votes"`);
    await queryRunner.query(`DROP INDEX "public"."idx_generated_reports_schedule"`);
    await queryRunner.query(`DROP INDEX "public"."idx_generated_reports_template"`);
    await queryRunner.query(`DROP INDEX "public"."idx_generated_reports_created"`);
    await queryRunner.query(`DROP TABLE "generated_reports"`);
    await queryRunner.query(`DROP INDEX "public"."uq_feature_centroids_cluster"`);
    await queryRunner.query(`DROP TABLE "feature_centroids"`);
    await queryRunner.query(`DROP INDEX "public"."idx_events_collector"`);
    await queryRunner.query(`DROP TABLE "events_log"`);
    await queryRunner.query(`DROP INDEX "public"."idx_entities_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_entities_mention_count"`);
    await queryRunner.query(`DROP INDEX "public"."idx_entities_normalized"`);
    await queryRunner.query(`DROP TABLE "entities"`);
    await queryRunner.query(`DROP INDEX "public"."idx_entity_mentions_entity"`);
    await queryRunner.query(`DROP INDEX "public"."idx_entity_mentions_observation"`);
    await queryRunner.query(`DROP TABLE "entity_mentions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_edges_source"`);
    await queryRunner.query(`DROP INDEX "public"."idx_edges_target"`);
    await queryRunner.query(`DROP INDEX "public"."idx_edges_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_edges_window"`);
    await queryRunner.query(`DROP TABLE "edges"`);
    await queryRunner.query(`DROP TYPE "public"."edge_type"`);
    await queryRunner.query(`DROP TYPE "public"."platform_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_dp_ledger_day"`);
    await queryRunner.query(`DROP TABLE "dp_epsilon_ledger"`);
    await queryRunner.query(`DROP TABLE "deletion_audits"`);
    await queryRunner.query(`DROP INDEX "public"."idx_dashboard_users_email"`);
    await queryRunner.query(`DROP INDEX "public"."idx_dashboard_users_role"`);
    await queryRunner.query(`DROP TABLE "dashboard_users"`);
    await queryRunner.query(`DROP INDEX "public"."idx_community_users_x_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_community_users_x_handle"`);
    await queryRunner.query(`DROP INDEX "public"."idx_community_users_collector_tier"`);
    await queryRunner.query(`DROP TABLE "community_users"`);
    await queryRunner.query(`DROP INDEX "public"."idx_collectors_trust"`);
    await queryRunner.query(`DROP INDEX "public"."idx_collectors_active"`);
    await queryRunner.query(`DROP TABLE "collectors"`);
    await queryRunner.query(`DROP TABLE "campaign_observations"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaign_entities_entity"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaign_entities_campaign"`);
    await queryRunner.query(`DROP TABLE "campaign_entities"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_campaign"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_action"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_actor"`);
    await queryRunner.query(`DROP TABLE "campaign_audit_log"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaign_analysis_campaign"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaign_analysis_created"`);
    await queryRunner.query(`DROP TABLE "campaign_analysis"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaigns_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaigns_score"`);
    await queryRunner.query(`DROP INDEX "public"."idx_campaigns_time_range"`);
    await queryRunner.query(`DROP TABLE "campaigns"`);
    await queryRunner.query(`DROP TYPE "public"."edge_type"`);
    await queryRunner.query(`DROP TYPE "public"."platform_type"`);
    await queryRunner.query(`DROP TYPE "public"."campaign_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_actor_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_action_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_resource_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_audit_log_created_at"`);
    await queryRunner.query(`DROP TABLE "audit_log"`);
    await queryRunner.query(`DROP INDEX "public"."idx_alerts_severity"`);
    await queryRunner.query(`DROP INDEX "public"."idx_alerts_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_alerts_created"`);
    await queryRunner.query(`DROP TABLE "alerts"`);
    await queryRunner.query(`DROP INDEX "public"."idx_score_snapshots_author"`);
    await queryRunner.query(`DROP TABLE "account_score_snapshots"`);
    await queryRunner.query(`DROP INDEX "public"."idx_accounts_platform_author"`);
    await queryRunner.query(`DROP INDEX "public"."idx_accounts_last_seen"`);
    await queryRunner.query(`DROP INDEX "public"."idx_accounts_trust_score"`);
    await queryRunner.query(`DROP TABLE "accounts"`);
    await queryRunner.query(`DROP TYPE "public"."platform_type"`);
  }
}
