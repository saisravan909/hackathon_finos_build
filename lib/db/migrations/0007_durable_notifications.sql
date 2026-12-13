CREATE TYPE "notification_type" AS ENUM (
  'REGISTRATION_SUBMITTED',
  'REGISTRATION_APPROVED',
  'REGISTRATION_WAITLISTED',
  'REGISTRATION_REJECTED',
  'TEAM_INVITATION',
  'TEAM_JOIN_REQUEST',
  'TEAM_JOIN_ACCEPTED',
  'CHALLENGE_PROPOSAL_SUBMITTED',
  'CHALLENGE_NEEDS_CHANGES',
  'CHALLENGE_APPROVED',
  'MENTOR_ASSIGNED',
  'MENTOR_REQUEST_UPDATED',
  'SUBMISSION_RECEIVED',
  'SUBMISSION_VALIDATION_ISSUE',
  'JUDGE_ASSIGNMENT',
  'JUDGING_REMINDER',
  'RESULTS_PUBLISHED',
  'CONTRIBUTION_CHECKPOINT'
);--> statement-breakpoint
CREATE TABLE "notifications" (
  "id" text PRIMARY KEY NOT NULL,
  "event_id" text NOT NULL,
  "recipient_user_id" text NOT NULL,
  "type" "notification_type" NOT NULL,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "action_url" text,
  "dedupe_key" text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "read_at" timestamp with time zone,
  "archived_at" timestamp with time zone,
  CONSTRAINT "notifications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade,
  CONSTRAINT "notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE cascade
);--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_recipient_dedupe_idx" ON "notifications" USING btree ("event_id","recipient_user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_recipient_created_idx" ON "notifications" USING btree ("event_id","recipient_user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_recipient_unread_idx" ON "notifications" USING btree ("event_id","recipient_user_id","read_at");