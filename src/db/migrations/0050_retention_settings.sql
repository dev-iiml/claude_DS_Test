CREATE TABLE "graph_research_stats" (
	"period" text NOT NULL,
	"engine_version" text NOT NULL,
	"feature_key" text NOT NULL,
	"band" text NOT NULL,
	"n" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "graph_research_stats_period_engine_version_feature_key_band_pk" PRIMARY KEY("period","engine_version","feature_key","band"),
	CONSTRAINT "graph_research_stats_period_format" CHECK ("graph_research_stats"."period" ~ '^[0-9]{4}-Q[1-4]$'),
	CONSTRAINT "graph_research_stats_n_positive" CHECK ("graph_research_stats"."n" >= 0),
	CONSTRAINT "graph_research_stats_band_length" CHECK (char_length("graph_research_stats"."band") between 1 and 24)
);
--> statement-breakpoint
ALTER TABLE "graph_research_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_erasure_requests" DROP CONSTRAINT "data_erasure_requests_status_valid";--> statement-breakpoint
ALTER TABLE "data_erasure_requests" DROP CONSTRAINT "data_erasure_requests_status_consistent";--> statement-breakpoint
ALTER TABLE "ops"."integration_change_requests" DROP CONSTRAINT "integration_change_requests_action_valid";--> statement-breakpoint
ALTER TABLE "ops"."jobs" DROP CONSTRAINT "jobs_type_valid";--> statement-breakpoint
ALTER TABLE "data_erasure_requests" ADD COLUMN "erase_after" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "data_erasure_requests_scheduled_idx" ON "data_erasure_requests" USING btree ("erase_after") WHERE "data_erasure_requests"."status" = 'scheduled';--> statement-breakpoint
ALTER TABLE "data_erasure_requests" ADD CONSTRAINT "data_erasure_requests_schedule_shape" CHECK ("data_erasure_requests"."status" <> 'scheduled' or "data_erasure_requests"."erase_after" is not null);--> statement-breakpoint
ALTER TABLE "data_erasure_requests" ADD CONSTRAINT "data_erasure_requests_status_valid" CHECK ("data_erasure_requests"."status" in ('completed', 'deferred', 'scheduled'));--> statement-breakpoint
ALTER TABLE "data_erasure_requests" ADD CONSTRAINT "data_erasure_requests_status_consistent" CHECK (("data_erasure_requests"."status" = 'completed' and "data_erasure_requests"."completed_at" is not null)
        or ("data_erasure_requests"."status" = 'deferred' and "data_erasure_requests"."completed_at" is null and cardinality("data_erasure_requests"."hold_reasons") > 0)
        or ("data_erasure_requests"."status" = 'scheduled' and "data_erasure_requests"."completed_at" is null));--> statement-breakpoint
ALTER TABLE "ops"."integration_change_requests" ADD CONSTRAINT "integration_change_requests_action_valid" CHECK ("ops"."integration_change_requests"."action" in ('create_config', 'update_config', 'set_route', 'pause_kind', 'resume_kind', 'set_feature', 'set_limit', 'set_retention'));--> statement-breakpoint
ALTER TABLE "ops"."jobs" ADD CONSTRAINT "jobs_type_valid" CHECK ("ops"."jobs"."type" in ('expire_stale_applications', 'process_deferred_erasures', 'provider_health_check', 'purge_expired_fi_data', 'process_lender_proposals', 'deliver_partner_webhooks', 'expire_access_requests', 'analytics_maintenance', 'rate_limit_purge', 'purge_auth_records', 'grant_membership_milestones', 'brand_work_scan_document', 'brand_work_erase_documents', 'brand_work_consent_reminders', 'public_passport_purge', 'passport_housekeeping', 'retention_purge'));