-- Shorter sign-up (Dec 2026): professional interests are no longer a sign-up step.
-- Drafts that had reached the interests step now resume at the consent step.
ALTER TABLE "creator_profiles" DROP CONSTRAINT "creator_profiles_last_step_valid";--> statement-breakpoint
UPDATE "creator_profiles" SET "last_completed_step" = 'business' WHERE "last_completed_step" = 'interests';--> statement-breakpoint
ALTER TABLE "creator_profiles" ADD CONSTRAINT "creator_profiles_last_step_valid" CHECK ("creator_profiles"."last_completed_step" in ('about', 'profile', 'business', 'consent'));
