DROP TRIGGER IF EXISTS audit_logs_append_only_trigger ON "audit_logs";--> statement-breakpoint
DROP FUNCTION IF EXISTS prevent_audit_log_mutation();--> statement-breakpoint
CREATE FUNCTION prevent_audit_log_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit logs are append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only_trigger
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();--> statement-breakpoint
ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_event_id_events_id_fk";--> statement-breakpoint
ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_event_id_events_id_fk"
  FOREIGN KEY ("event_id") REFERENCES "public"."events"("id")
  ON DELETE restrict ON UPDATE no action;