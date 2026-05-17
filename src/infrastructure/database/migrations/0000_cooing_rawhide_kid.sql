CREATE TYPE "public"."campaign_status" AS ENUM('detected', 'under_review', 'confirmed', 'disputed', 'superseded', 'retracted', 'archived');--> statement-breakpoint
CREATE TYPE "public"."edge_type" AS ENUM('replies_to', 'reposts', 'quotes', 'mentions', 'co_posts_text', 'co_posts_url', 'co_posts_hashtag', 'co_posts_media', 'co_replies_target', 'co_timing', 'follows', 'identity_match', 'amplifies', 'semantic_similarity', 'image_similarity');--> statement-breakpoint
CREATE TYPE "public"."observation_type" AS ENUM('post', 'reply', 'repost', 'quote', 'comment', 'media', 'thread', 'poll', 'live', 'story', 'other');--> statement-breakpoint
CREATE TYPE "public"."platform_type" AS ENUM('x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok', 'bluesky', 'telegram', 'youtube', 'mastodon', 'other');--> statement-breakpoint
CREATE TYPE "public"."sentiment_label" AS ENUM('positive', 'negative', 'neutral', 'mixed', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."stego_triage" AS ENUM('not_checked', 'clean', 'suspicious', 'confirmed_payload', 'false_positive');--> statement-breakpoint
CREATE TYPE "public"."trust_tier" AS ENUM('unverified', 'provisional', 'trusted', 'verified', 'institutional');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"platform_author_id" text NOT NULL,
	"platform" "platform_type" NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"observation_count" integer DEFAULT 0 NOT NULL,
	"trust_score_current" numeric(5, 4),
	"automation_score" real,
	"coordination_score" real,
	"posting_regularity" real,
	"avg_post_interval_s" integer,
	"burst_score" real,
	"last_scored_at" timestamp with time zone,
	"profile_embedding" vector(128),
	"deleted_at" timestamp with time zone,
	"deletion_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_platform_author_id_unique" UNIQUE("platform_author_id")
);
--> statement-breakpoint
CREATE TABLE "campaign_observations" (
	"campaign_id" uuid NOT NULL,
	"observation_id" uuid NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"contribution_weight" real DEFAULT 1,
	"contributed_edge_types" "edge_type"[]
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"campaign_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text,
	"slug" text,
	"status" "campaign_status" DEFAULT 'detected' NOT NULL,
	"first_activity_at" timestamp with time zone NOT NULL,
	"last_activity_at" timestamp with time zone NOT NULL,
	"peak_activity_at" timestamp with time zone,
	"duration_hours" real,
	"account_count" integer DEFAULT 0,
	"observation_count" integer DEFAULT 0,
	"edge_count" integer DEFAULT 0,
	"platform_count" smallint DEFAULT 1,
	"platforms" "platform_type"[] DEFAULT '{}' NOT NULL,
	"primary_narratives" text[],
	"primary_hashtags" text[],
	"primary_urls" text[],
	"target_entities" text[],
	"languages" text[],
	"coordination_types" "edge_type"[] DEFAULT '{}',
	"mean_time_delta_s" real,
	"coordination_score" real DEFAULT 0 NOT NULL,
	"confidence_structural" real,
	"confidence_temporal" real,
	"confidence_content" real,
	"confidence_behavioral" real,
	"supersedes_id" uuid,
	"superseded_by_id" uuid,
	"merge_source_ids" uuid[],
	"detected_by" text DEFAULT 'system' NOT NULL,
	"confirmed_by" text,
	"confirmed_at" timestamp with time zone,
	"review_notes" text,
	"public_summary" text,
	"published_at" timestamp with time zone,
	"report_url" text,
	"metadata" text,
	CONSTRAINT "campaigns_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "collectors" (
	"collector_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"collector_hash" text NOT NULL,
	"display_name" text,
	"trust_tier" "trust_tier" DEFAULT 'unverified' NOT NULL,
	"trust_score" real DEFAULT 0.5 NOT NULL,
	"trust_updated_at" timestamp with time zone,
	"total_submissions" integer DEFAULT 0,
	"accepted_submissions" integer DEFAULT 0,
	"rejected_submissions" integer DEFAULT 0,
	"unique_observations" integer DEFAULT 0,
	"acceptance_rate" real DEFAULT 0,
	"platforms_covered" "platform_type"[] DEFAULT '{}',
	"primary_platform" "platform_type",
	"avg_latency_ms" real,
	"consistency_score" real DEFAULT 0.5,
	"freshness_score" real DEFAULT 0.5,
	"overlap_score" real DEFAULT 0,
	"hmac_key_version" text,
	"hmac_key_rotated_at" timestamp with time zone,
	"extension_version" text,
	"last_active_at" timestamp with time zone,
	"active" boolean DEFAULT true,
	"consent_version" text,
	"consent_given_at" timestamp with time zone,
	"data_retention_preference" text DEFAULT '90d',
	"deleted_at" timestamp with time zone,
	"deletion_reason" text,
	"regulatory_hold" boolean DEFAULT false NOT NULL,
	"collector_config" text,
	CONSTRAINT "collectors_collector_hash_unique" UNIQUE("collector_hash")
);
--> statement-breakpoint
CREATE TABLE "deletion_log" (
	"deletion_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deletion_type" text NOT NULL,
	"collector_hash" text NOT NULL,
	"tables_affected" text[] NOT NULL,
	"observations_deleted" integer DEFAULT 0,
	"embeddings_deleted" integer DEFAULT 0,
	"edges_deleted" integer DEFAULT 0,
	"media_fingerprints_deleted" integer DEFAULT 0,
	"campaign_observations_removed" integer DEFAULT 0,
	"campaigns_updated" integer DEFAULT 0,
	"regulatory_hold_applied" boolean DEFAULT false,
	"hold_lifted_at" timestamp with time zone,
	"triggered_by" text NOT NULL,
	"request_reference" text,
	"completed_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"verified_by" text
);
--> statement-breakpoint
CREATE TABLE "edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_platform_author_id" text NOT NULL,
	"target_platform_author_id" text NOT NULL,
	"platform" "platform_type" NOT NULL,
	"edge_type" "edge_type" NOT NULL,
	"weight" numeric(8, 6) NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"window_end" timestamp with time zone NOT NULL,
	"campaign_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "embeddings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"observation_id" uuid NOT NULL,
	"embedding_vector" vector(384),
	"dp_epsilon" numeric(10, 4) NOT NULL,
	"model_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events_log" (
	"event_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"collector_id" uuid NOT NULL,
	"platform" "platform_type" NOT NULL,
	"platform_post_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload_hash" text NOT NULL,
	"payload_size" integer NOT NULL,
	"deduplicated" boolean DEFAULT false NOT NULL,
	"observation_id" uuid,
	"processing_ms" integer,
	"collector_overlap" smallint DEFAULT 0,
	"raw_payload" text
);
--> statement-breakpoint
CREATE TABLE "guardian_votes" (
	"vote_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"transition_type" text NOT NULL,
	"guardian_id" text NOT NULL,
	"vote" text NOT NULL,
	"reasoning_note" text,
	"diversity_met" boolean,
	"escalated" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "media_fingerprints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"observation_id" uuid NOT NULL,
	"media_url" text,
	"p_hash" text,
	"clip_embedding" vector(512),
	"media_type" text NOT NULL,
	"fingerprinted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "model_versions" (
	"model_version_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"model_name" text NOT NULL,
	"model_type" text NOT NULL,
	"version" text NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"artifact_uri" text NOT NULL,
	"artifact_hash" text NOT NULL,
	"artifact_size_bytes" integer,
	"trained_at" timestamp with time zone,
	"training_dataset_ref" text,
	"training_observation_count" integer,
	"validation_metrics" text,
	"deployed_at" timestamp with time zone,
	"deployed_by" text,
	"retired_at" timestamp with time zone,
	"retired_reason" text
);
--> statement-breakpoint
CREATE TABLE "observations" (
	"observation_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"platform" "platform_type" NOT NULL,
	"platform_post_id" text NOT NULL,
	"platform_author_id" text NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"obs_type" "observation_type" NOT NULL,
	"language" text,
	"text_excerpt" text,
	"text_hash" text,
	"text_length" integer,
	"cc_who" text,
	"cc_whom" text,
	"cc_citing" text,
	"cc_sentiment" "sentiment_label" DEFAULT 'unknown',
	"cascade_depth" smallint DEFAULT 0,
	"cascade_root_id" uuid,
	"reply_to_id" text,
	"repost_of_id" text,
	"likes" integer,
	"reposts" integer,
	"replies" integer,
	"quotes" integer,
	"views" integer,
	"bookmarks" integer,
	"media_count" smallint DEFAULT 0,
	"has_url" boolean DEFAULT false,
	"has_media" boolean DEFAULT false,
	"hashtags" text[],
	"urls" text[],
	"stego_flag" "stego_triage" DEFAULT 'not_checked',
	"stego_score" real,
	"stego_checked_at" timestamp with time zone,
	"collector_count" smallint DEFAULT 1,
	"first_collector_id" uuid NOT NULL,
	"dp_epsilon" real NOT NULL,
	"embedding" vector(384),
	"deleted_at" timestamp with time zone,
	"deletion_reason" text,
	"platform_data" text
);
--> statement-breakpoint
CREATE TABLE "selector_configs" (
	"config_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"platform" "platform_type" NOT NULL,
	"version" text NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"selectors" text NOT NULL,
	"min_extension_version" text,
	"max_extension_version" text,
	"published_at" timestamp with time zone,
	"published_by" text,
	"change_notes" text
);
--> statement-breakpoint
ALTER TABLE "campaign_observations" ADD CONSTRAINT "campaign_observations_campaign_id_campaigns_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edges" ADD CONSTRAINT "edges_campaign_id_campaigns_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("campaign_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_votes" ADD CONSTRAINT "guardian_votes_campaign_id_campaigns_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("campaign_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_accounts_platform_author" ON "accounts" USING btree ("platform","platform_author_id");--> statement-breakpoint
CREATE INDEX "idx_accounts_trust_score" ON "accounts" USING btree ("trust_score_current");--> statement-breakpoint
CREATE INDEX "idx_accounts_deleted" ON "accounts" USING btree ("deleted_at") WHERE deleted_at IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_accounts_last_seen" ON "accounts" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "idx_co_by_campaign" ON "campaign_observations" USING btree ("campaign_id","added_at");--> statement-breakpoint
CREATE INDEX "idx_co_by_observation" ON "campaign_observations" USING btree ("observation_id");--> statement-breakpoint
CREATE INDEX "idx_campaigns_status" ON "campaigns" USING btree ("status","last_activity_at");--> statement-breakpoint
CREATE INDEX "idx_campaigns_score" ON "campaigns" USING btree ("coordination_score") WHERE status IN ('confirmed', 'under_review');--> statement-breakpoint
CREATE INDEX "idx_campaigns_platforms" ON "campaigns" USING gin ("platforms");--> statement-breakpoint
CREATE INDEX "idx_campaigns_supersedes" ON "campaigns" USING btree ("supersedes_id") WHERE supersedes_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_campaigns_narratives" ON "campaigns" USING gin ("primary_narratives");--> statement-breakpoint
CREATE INDEX "idx_campaigns_hashtags" ON "campaigns" USING gin ("primary_hashtags");--> statement-breakpoint
CREATE INDEX "idx_campaigns_time_range" ON "campaigns" USING btree ("first_activity_at","last_activity_at");--> statement-breakpoint
CREATE INDEX "idx_collectors_trust" ON "collectors" USING btree ("trust_tier","trust_score");--> statement-breakpoint
CREATE INDEX "idx_collectors_active" ON "collectors" USING btree ("last_active_at") WHERE active = true;--> statement-breakpoint
CREATE INDEX "idx_collectors_overlap" ON "collectors" USING btree ("overlap_score") WHERE overlap_score > 0.5;--> statement-breakpoint
CREATE INDEX "idx_collectors_platforms" ON "collectors" USING gin ("platforms_covered");--> statement-breakpoint
CREATE INDEX "idx_collectors_deleted" ON "collectors" USING btree ("deleted_at") WHERE deleted_at IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_deletion_log_date" ON "deletion_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_deletion_log_collector" ON "deletion_log" USING btree ("collector_hash");--> statement-breakpoint
CREATE INDEX "idx_deletion_log_type" ON "deletion_log" USING btree ("deletion_type","created_at");--> statement-breakpoint
CREATE INDEX "idx_edges_source" ON "edges" USING btree ("source_platform_author_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_edges_target" ON "edges" USING btree ("target_platform_author_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_edges_campaign_source" ON "edges" USING btree ("campaign_id","source_platform_author_id") WHERE campaign_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_edges_type" ON "edges" USING btree ("edge_type","created_at");--> statement-breakpoint
CREATE INDEX "idx_edges_window" ON "edges" USING btree ("window_start","window_end");--> statement-breakpoint
CREATE INDEX "idx_embeddings_observation" ON "embeddings" USING btree ("observation_id");--> statement-breakpoint
CREATE INDEX "idx_embeddings_model" ON "embeddings" USING btree ("model_version");--> statement-breakpoint
CREATE INDEX "idx_events_collector" ON "events_log" USING btree ("collector_id","received_at");--> statement-breakpoint
CREATE INDEX "idx_events_platform_post" ON "events_log" USING btree ("platform","platform_post_id","received_at");--> statement-breakpoint
CREATE INDEX "idx_events_payload_hash" ON "events_log" USING hash ("payload_hash");--> statement-breakpoint
CREATE INDEX "idx_events_type" ON "events_log" USING btree ("event_type","received_at");--> statement-breakpoint
CREATE INDEX "idx_votes_by_campaign" ON "guardian_votes" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_votes_by_guardian" ON "guardian_votes" USING btree ("guardian_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_votes_transition" ON "guardian_votes" USING btree ("campaign_id","transition_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_guardian_vote" ON "guardian_votes" USING btree ("campaign_id","transition_type","guardian_id");--> statement-breakpoint
CREATE INDEX "idx_media_fp_observation" ON "media_fingerprints" USING btree ("observation_id");--> statement-breakpoint
CREATE INDEX "idx_media_fp_phash" ON "media_fingerprints" USING hash ("p_hash");--> statement-breakpoint
CREATE INDEX "idx_model_versions_active" ON "model_versions" USING btree ("model_name","active") WHERE active = true;--> statement-breakpoint
CREATE INDEX "idx_model_versions_type" ON "model_versions" USING btree ("model_type","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_observations_platform_post" ON "observations" USING btree ("platform","platform_post_id","observed_at");--> statement-breakpoint
CREATE INDEX "idx_obs_platform_author" ON "observations" USING btree ("platform","platform_author_id","observed_at");--> statement-breakpoint
CREATE INDEX "idx_obs_type_time" ON "observations" USING btree ("obs_type","observed_at");--> statement-breakpoint
CREATE INDEX "idx_obs_cascade_root" ON "observations" USING btree ("cascade_root_id","cascade_depth");--> statement-breakpoint
CREATE INDEX "idx_obs_reply_to" ON "observations" USING btree ("reply_to_id") WHERE reply_to_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_obs_repost_of" ON "observations" USING btree ("repost_of_id") WHERE repost_of_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_obs_stego" ON "observations" USING btree ("stego_flag") WHERE stego_flag IN ('suspicious', 'confirmed_payload');--> statement-breakpoint
CREATE INDEX "idx_obs_deleted" ON "observations" USING btree ("deleted_at") WHERE deleted_at IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_obs_text_hash" ON "observations" USING hash ("text_hash");--> statement-breakpoint
CREATE INDEX "idx_obs_author_time" ON "observations" USING btree ("platform_author_id","observed_at");--> statement-breakpoint
CREATE INDEX "idx_obs_collector" ON "observations" USING btree ("first_collector_id");--> statement-breakpoint
CREATE INDEX "idx_obs_hashtags" ON "observations" USING gin ("hashtags");--> statement-breakpoint
CREATE INDEX "idx_obs_urls" ON "observations" USING gin ("urls");--> statement-breakpoint
CREATE INDEX "idx_obs_text_trgm" ON "observations" USING gin (text_excerpt gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_selectors_active_platform" ON "selector_configs" USING btree ("platform","active") WHERE active = true;