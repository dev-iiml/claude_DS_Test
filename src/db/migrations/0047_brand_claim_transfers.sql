CREATE TABLE "brand_claim_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claim_id" uuid NOT NULL,
	"org_id" uuid NOT NULL,
	"email" text NOT NULL,
	"challenge_id" uuid,
	"status" text DEFAULT 'email_pending' NOT NULL,
	"email_verified_at" timestamp with time zone,
	"requested_by" uuid,
	"proposed_by" uuid,
	"proposed_at" timestamp with time zone,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"reason_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brand_claim_transfers_status_valid" CHECK ("brand_claim_transfers"."status" in ('email_pending', 'email_verified', 'proposed', 'approved', 'declined')),
	CONSTRAINT "brand_claim_transfers_email_format" CHECK (char_length("brand_claim_transfers"."email") <= 254 and "brand_claim_transfers"."email" ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
	CONSTRAINT "brand_claim_transfers_shape" CHECK (("brand_claim_transfers"."status" = 'email_pending' or "brand_claim_transfers"."email_verified_at" is not null)
        and ("brand_claim_transfers"."status" not in ('proposed', 'approved') or "brand_claim_transfers"."proposed_by" is not null)
        and ("brand_claim_transfers"."status" not in ('approved', 'declined') or "brand_claim_transfers"."decided_by" is not null)),
	CONSTRAINT "brand_claim_transfers_four_eyes" CHECK ("brand_claim_transfers"."status" <> 'approved' or "brand_claim_transfers"."decided_by" <> "brand_claim_transfers"."proposed_by"),
	CONSTRAINT "brand_claim_transfers_reason_format" CHECK ("brand_claim_transfers"."reason_code" is null or "brand_claim_transfers"."reason_code" ~ '^[a-z_]{2,40}$')
);
--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "brand_org_claims" DROP CONSTRAINT "brand_org_claims_status_valid";--> statement-breakpoint
ALTER TABLE "brand_org_claims" DROP CONSTRAINT "brand_org_claims_logo_status_valid";--> statement-breakpoint
ALTER TABLE "brand_org_reviews" DROP CONSTRAINT "brand_org_reviews_action_valid";--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ADD CONSTRAINT "brand_claim_transfers_claim_id_brand_org_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."brand_org_claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ADD CONSTRAINT "brand_claim_transfers_org_id_brand_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."brand_orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ADD CONSTRAINT "brand_claim_transfers_challenge_id_brand_email_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."brand_email_challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ADD CONSTRAINT "brand_claim_transfers_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ADD CONSTRAINT "brand_claim_transfers_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_claim_transfers" ADD CONSTRAINT "brand_claim_transfers_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "brand_claim_transfers_org_idx" ON "brand_claim_transfers" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_claim_transfers_open_key" ON "brand_claim_transfers" USING btree ("claim_id") WHERE "brand_claim_transfers"."status" in ('email_pending', 'email_verified', 'proposed');--> statement-breakpoint
ALTER TABLE "brand_org_claims" ADD CONSTRAINT "brand_org_claims_status_valid" CHECK ("brand_org_claims"."status" in ('pending', 'verified', 'approved', 'rejected', 'transferred'));--> statement-breakpoint
ALTER TABLE "brand_org_claims" ADD CONSTRAINT "brand_org_claims_logo_status_valid" CHECK ("brand_org_claims"."logo_status" is null or "brand_org_claims"."logo_status" in ('pending', 'verified', 'approved', 'rejected', 'transferred'));--> statement-breakpoint
ALTER TABLE "brand_org_reviews" ADD CONSTRAINT "brand_org_reviews_action_valid" CHECK ("brand_org_reviews"."action" in ('verify', 'approve', 'reject', 'propose_suspend', 'approve_suspend', 'propose_reinstate', 'approve_reinstate', 'set_quota', 'link_access_brand', 'propose_transfer', 'approve_transfer', 'decline_transfer', 'transferred_away'));