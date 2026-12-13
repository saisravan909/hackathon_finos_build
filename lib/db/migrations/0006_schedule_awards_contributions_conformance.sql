ALTER TABLE "schedule_items"
  ADD CONSTRAINT "schedule_items_end_after_start_check"
  CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "announcements"
  ADD CONSTRAINT "announcements_expiry_after_publish_check"
  CHECK ("expires_at" IS NULL OR "expires_at" > "publish_at");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_awards_confirmed_track_unique_idx"
  ON "judging_awards" USING btree ("event_id","track_id")
  WHERE "status" = 'CONFIRMED';