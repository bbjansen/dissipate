ALTER TYPE "public"."campaign_status" ADD VALUE 'candidate' BEFORE 'detected';--> statement-breakpoint
CREATE TABLE "community_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"x_user_id" text NOT NULL,
	"x_handle" text NOT NULL,
	"x_display_name" text,
	"x_avatar_url" text,
	"x_banner_url" text,
	"x_bio" text,
	"x_location" text,
	"x_website_url" text,
	"x_verified" boolean,
	"x_account_type" text,
	"x_pinned_tweet_id" text,
	"x_followers_count" integer,
	"x_following_count" integer,
	"x_tweet_count" integer,
	"x_listed_count" integer,
	"x_likes_count" integer,
	"x_account_created_at" timestamp with time zone,
	"x_profile_synced_at" timestamp with time zone,
	"x_tokens_encrypted" text NOT NULL,
	"role" text DEFAULT 'community' NOT NULL,
	"collector_key_hash" text,
	"collector_tier" smallint DEFAULT 0 NOT NULL,
	"token_balance" integer DEFAULT 0 NOT NULL,
	"preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"tweet_sync_cursor" text,
	"tweet_backfill_cursor" text,
	"tweet_backfill_complete" boolean DEFAULT false NOT NULL,
	"tweet_last_synced_at" timestamp with time zone,
	"tweet_sync_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_users_x_user_id_unique" UNIQUE("x_user_id")
);
--> statement-breakpoint
ALTER TABLE "collectors" ALTER COLUMN "acceptance_rate" SET DEFAULT 0.5;--> statement-breakpoint
CREATE INDEX "idx_community_users_x_user_id" ON "community_users" USING btree ("x_user_id");--> statement-breakpoint
CREATE INDEX "idx_community_users_x_handle" ON "community_users" USING btree ("x_handle");--> statement-breakpoint
CREATE INDEX "idx_community_users_collector_tier" ON "community_users" USING btree ("collector_tier");