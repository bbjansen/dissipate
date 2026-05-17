ALTER TABLE "campaign_observations" ADD CONSTRAINT "campaign_observations_campaign_id_observation_id_pk" PRIMARY KEY("campaign_id","observation_id");--> statement-breakpoint
ALTER TABLE "events_log" ADD CONSTRAINT "events_log_event_id_received_at_pk" PRIMARY KEY("event_id","received_at");--> statement-breakpoint
ALTER TABLE "model_versions" ADD CONSTRAINT "uq_model_name_version" UNIQUE("model_name","version");--> statement-breakpoint
ALTER TABLE "selector_configs" ADD CONSTRAINT "uq_selector_platform_version" UNIQUE("platform","version");