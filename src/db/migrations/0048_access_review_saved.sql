CREATE TABLE "access_request_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"author" text NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_request_messages_author_valid" CHECK ("access_request_messages"."author" in ('desk', 'creator')),
	CONSTRAINT "access_request_messages_body_length" CHECK (char_length("access_request_messages"."body") between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "access_request_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "access_saved_opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"creator_id" uuid NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"saved_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "access_saved_opportunities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access_requests" DROP CONSTRAINT "access_requests_status_valid";--> statement-breakpoint
ALTER TABLE "access_requests" DROP CONSTRAINT "access_requests_decision_shape";--> statement-breakpoint
DROP INDEX "access_requests_active_key";--> statement-breakpoint
ALTER TABLE "access_opportunities" ADD COLUMN "decision_days" integer;--> statement-breakpoint
ALTER TABLE "access_requests" ADD COLUMN "review_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_requests" ADD COLUMN "review_started_by" uuid;--> statement-breakpoint
ALTER TABLE "access_request_messages" ADD CONSTRAINT "access_request_messages_request_id_access_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."access_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_request_messages" ADD CONSTRAINT "access_request_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_saved_opportunities" ADD CONSTRAINT "access_saved_opportunities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_saved_opportunities" ADD CONSTRAINT "access_saved_opportunities_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_saved_opportunities" ADD CONSTRAINT "access_saved_opportunities_opportunity_id_access_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."access_opportunities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_request_messages_request_idx" ON "access_request_messages" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "access_saved_opportunities_key" ON "access_saved_opportunities" USING btree ("creator_id","opportunity_id");--> statement-breakpoint
CREATE INDEX "access_saved_opportunities_user_idx" ON "access_saved_opportunities" USING btree ("user_id","saved_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_review_started_by_users_id_fk" FOREIGN KEY ("review_started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "access_requests_active_key" ON "access_requests" USING btree ("opportunity_id","creator_id") WHERE "access_requests"."status" in ('requested', 'in_review', 'needs_info', 'approved');--> statement-breakpoint
ALTER TABLE "access_opportunities" ADD CONSTRAINT "access_opportunities_decision_days_range" CHECK ("access_opportunities"."decision_days" is null or "access_opportunities"."decision_days" between 1 and 60);--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_review_shape" CHECK ("access_requests"."status" not in ('in_review', 'needs_info') or "access_requests"."review_started_at" is not null);--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_status_valid" CHECK ("access_requests"."status" in ('requested', 'in_review', 'needs_info', 'approved', 'declined', 'cancelled', 'expired'));--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_decision_shape" CHECK (("access_requests"."status" in ('approved', 'declined')) = ("access_requests"."decided_at" is not null)
        and ("access_requests"."status" = 'declined') = ("access_requests"."decline_reason" is not null)
        and ("access_requests"."status" in ('requested', 'in_review', 'needs_info')) = ("access_requests"."closed_at" is null));