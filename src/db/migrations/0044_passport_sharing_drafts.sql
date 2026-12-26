CREATE TABLE "public_passport_drafts" (
	"passport_id" uuid PRIMARY KEY NOT NULL,
	"field_tiers" jsonb NOT NULL,
	"bio" text,
	"include_private_in_totals" boolean NOT NULL,
	"photo_changed" boolean DEFAULT false NOT NULL,
	"photo_key" text,
	"photo_mime" text,
	"photo_provider" text,
	"photo_scan" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_passport_drafts_tiers_shape" CHECK (jsonb_typeof("public_passport_drafts"."field_tiers") = 'object' and pg_column_size("public_passport_drafts"."field_tiers") <= 1024),
	CONSTRAINT "public_passport_drafts_bio_length" CHECK ("public_passport_drafts"."bio" is null or char_length("public_passport_drafts"."bio") <= 280),
	CONSTRAINT "public_passport_drafts_photo_key_format" CHECK ("public_passport_drafts"."photo_key" is null or "public_passport_drafts"."photo_key" ~ '^pp/[0-9a-f]{32}$'),
	CONSTRAINT "public_passport_drafts_photo_shape" CHECK (("public_passport_drafts"."photo_key" is null) = ("public_passport_drafts"."photo_scan" is null) and ("public_passport_drafts"."photo_key" is null) = ("public_passport_drafts"."photo_mime" is null)
        and ("public_passport_drafts"."photo_key" is null) = ("public_passport_drafts"."photo_provider" is null) and ("public_passport_drafts"."photo_changed" or "public_passport_drafts"."photo_key" is null)),
	CONSTRAINT "public_passport_drafts_photo_scan_valid" CHECK ("public_passport_drafts"."photo_scan" is null or "public_passport_drafts"."photo_scan" in ('pending', 'clean', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "public_passport_drafts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "public_passport_drafts" ADD CONSTRAINT "public_passport_drafts_passport_id_public_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."public_passports"("id") ON DELETE cascade ON UPDATE no action;