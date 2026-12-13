ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "decision_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "decision_by_user_id" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "decision_reason" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "registrations"
    ADD CONSTRAINT "registrations_decision_by_user_id_users_id_fk"
    FOREIGN KEY ("decision_by_user_id") REFERENCES "public"."users"("id")
    ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DROP INDEX IF EXISTS "judging_assignments_plan_submission_judge_unique_idx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "judging_assignments_event_submission_judge_unique_idx"
  ON "judging_assignments" USING btree ("event_id", "submission_id", "judge_profile_id");