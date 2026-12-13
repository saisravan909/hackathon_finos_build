DROP INDEX "team_join_requests_one_pending_idx";--> statement-breakpoint
DROP INDEX "team_members_one_active_user_idx";--> statement-breakpoint
DROP INDEX "onboarding_completions_participant_item_idx";--> statement-breakpoint
DROP INDEX "submissions_one_primary_team_idx";--> statement-breakpoint
DROP INDEX "submissions_repository_url_unique_idx";--> statement-breakpoint
DROP INDEX "judging_assignments_plan_submission_judge_unique_idx";--> statement-breakpoint
DROP INDEX "judging_awards_track_submission_unique_idx";--> statement-breakpoint
DROP INDEX "judging_reviews_submission_unique_idx";--> statement-breakpoint
DROP INDEX "contributions_submission_checkpoint_unique_idx";--> statement-breakpoint
ALTER TABLE "team_join_requests" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "event_id" text;--> statement-breakpoint
UPDATE "team_join_requests" AS requests
SET "event_id" = teams."event_id"
FROM "teams"
WHERE teams."id" = requests."team_id";--> statement-breakpoint
UPDATE "team_members" AS members
SET "event_id" = teams."event_id"
FROM "teams"
WHERE teams."id" = members."team_id";--> statement-breakpoint
ALTER TABLE "team_join_requests" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "team_members" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tracks" ADD CONSTRAINT "tracks_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD CONSTRAINT "mentor_profiles_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "onboarding_checklist_items" ADD CONSTRAINT "onboarding_items_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "judge_profiles" ADD CONSTRAINT "judge_profiles_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "judging_assignment_plans" ADD CONSTRAINT "judging_assignment_plans_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "judging_reviews" ADD CONSTRAINT "judging_reviews_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "judging_scores" ADD CONSTRAINT "judging_scores_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_event_id_id_unique" UNIQUE("event_id","id");--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_event_challenge_fk" FOREIGN KEY ("event_id","challenge_id") REFERENCES "public"."challenges"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_event_published_challenge_fk" FOREIGN KEY ("event_id","published_challenge_id") REFERENCES "public"."challenges"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_event_team_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_event_team_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_challenge_fk" FOREIGN KEY ("event_id","challenge_id") REFERENCES "public"."challenges"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_event_team_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_event_challenge_fk" FOREIGN KEY ("event_id","challenge_id") REFERENCES "public"."challenges"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_event_mentor_fk" FOREIGN KEY ("event_id","assigned_mentor_id") REFERENCES "public"."mentor_profiles"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_checklist_completions" ADD CONSTRAINT "onboarding_completions_event_item_fk" FOREIGN KEY ("event_id","item_id") REFERENCES "public"."onboarding_checklist_items"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_extensions" ADD CONSTRAINT "submission_extensions_event_submission_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_event_team_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_event_challenge_fk" FOREIGN KEY ("event_id","challenge_id") REFERENCES "public"."challenges"("event_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_event_plan_fk" FOREIGN KEY ("event_id","plan_id") REFERENCES "public"."judging_assignment_plans"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_event_submission_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_event_judge_fk" FOREIGN KEY ("event_id","judge_profile_id") REFERENCES "public"."judge_profiles"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_event_track_fk" FOREIGN KEY ("event_id","track_id") REFERENCES "public"."tracks"("event_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_event_submission_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_reviews" ADD CONSTRAINT "judging_reviews_event_submission_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_scores" ADD CONSTRAINT "judging_scores_event_assignment_fk" FOREIGN KEY ("event_id","assignment_id") REFERENCES "public"."judging_assignments"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_event_submission_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_event_user_unique_idx" ON "registrations" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_join_requests_one_pending_idx" ON "team_join_requests" USING btree ("event_id","team_id","user_id") WHERE "team_join_requests"."status" = 'PENDING';--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_one_active_user_idx" ON "team_members" USING btree ("event_id","user_id") WHERE "team_members"."active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_completions_participant_item_idx" ON "onboarding_checklist_completions" USING btree ("event_id","item_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_one_primary_team_idx" ON "submissions" USING btree ("event_id","team_id") WHERE "submissions"."is_primary" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_repository_url_unique_idx" ON "submissions" USING btree ("event_id",lower("repository_url")) WHERE "submissions"."repository_url" <> '';--> statement-breakpoint
CREATE UNIQUE INDEX "judging_assignments_plan_submission_judge_unique_idx" ON "judging_assignments" USING btree ("event_id","plan_id","submission_id","judge_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_awards_track_submission_unique_idx" ON "judging_awards" USING btree ("event_id","track_id","submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_reviews_submission_unique_idx" ON "judging_reviews" USING btree ("event_id","submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contributions_submission_checkpoint_unique_idx" ON "contributions" USING btree ("event_id","submission_id","checkpoint_period");--> statement-breakpoint