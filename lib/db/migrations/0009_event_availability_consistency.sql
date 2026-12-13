CREATE OR REPLACE FUNCTION validate_event_availability() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  event_state "event_state";
  registration_open boolean;
  cfp_open boolean;
BEGIN
  IF TG_TABLE_NAME = 'events' THEN
    event_state := NEW.state;
    SELECT ec.registration_open, ec.cfp_open
      INTO registration_open, cfp_open
      FROM event_configs ec
      WHERE ec.event_id = NEW.id;
  ELSE
    SELECT e.state
      INTO event_state
      FROM events e
      WHERE e.id = NEW.event_id;
    registration_open := NEW.registration_open;
    cfp_open := NEW.cfp_open;
  END IF;

  IF event_state IS NULL THEN
    RETURN NEW;
  END IF;

  IF registration_open IS TRUE
     AND event_state NOT IN ('REGISTRATION', 'TEAM_FORMATION', 'PRE_EVENT') THEN
    RAISE EXCEPTION 'registration cannot be open during event phase %', event_state;
  END IF;

  IF cfp_open IS TRUE
     AND event_state NOT IN ('CFP', 'REGISTRATION', 'TEAM_FORMATION', 'PRE_EVENT') THEN
    RAISE EXCEPTION 'call for proposals cannot be open during event phase %', event_state;
  END IF;

  RETURN NEW;
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS events_availability_consistency_trigger ON events;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER events_availability_consistency_trigger
  AFTER INSERT OR UPDATE OF state ON events
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_event_availability();--> statement-breakpoint
DROP TRIGGER IF EXISTS event_configs_availability_consistency_trigger ON event_configs;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER event_configs_availability_consistency_trigger
  AFTER INSERT OR UPDATE OF registration_open, cfp_open ON event_configs
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_event_availability();