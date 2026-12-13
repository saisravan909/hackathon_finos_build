ALTER TABLE "audit_logs" ADD COLUMN "event_id" text;--> statement-breakpoint
UPDATE "audit_logs" SET "event_id" = 'open-finance-build-lab' WHERE "event_id" IS NULL;--> statement-breakpoint
ALTER TABLE "audit_logs" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_event_id_idx" ON "audit_logs" USING btree ("event_id");