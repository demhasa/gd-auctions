-- Allow GDPR pseudonymisation: when a user (or company) is deleted, foreign keys set the actor /
-- bidder reference to NULL. That single change is permitted; every other UPDATE and every DELETE
-- of bids and audit-log rows is still rejected.
CREATE OR REPLACE FUNCTION gd_forbid_bid_changes() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.bidder_user_id IS NULL
     AND (to_jsonb(NEW) - 'bidder_user_id') = (to_jsonb(OLD) - 'bidder_user_id') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'bids are immutable (attempted % on bid %)', TG_OP, OLD.id
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION gd_forbid_audit_changes() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND (NEW.actor_user_id IS NULL OR NEW.actor_user_id = OLD.actor_user_id)
     AND (NEW.actor_company_id IS NULL OR NEW.actor_company_id = OLD.actor_company_id)
     AND (to_jsonb(NEW) - 'actor_user_id' - 'actor_company_id') = (to_jsonb(OLD) - 'actor_user_id' - 'actor_company_id') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_logs are append-only' USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;
