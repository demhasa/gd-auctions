-- GD Auctions · integrity rules that live in the database itself.

-- 1. Bid history is immutable: no UPDATE or DELETE on bids, ever.
CREATE OR REPLACE FUNCTION gd_forbid_bid_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'bids are immutable (attempted % on bid %)', TG_OP, OLD.id
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS bids_immutable ON bids;
--> statement-breakpoint
CREATE TRIGGER bids_immutable BEFORE UPDATE OR DELETE ON bids
  FOR EACH ROW EXECUTE FUNCTION gd_forbid_bid_changes();
--> statement-breakpoint

-- 2. Bids always use the database clock (server-side UTC timestamp), whatever the client sends.
CREATE OR REPLACE FUNCTION gd_bid_server_time() RETURNS trigger AS $$
BEGIN
  NEW.created_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS bids_server_time ON bids;
--> statement-breakpoint
CREATE TRIGGER bids_server_time BEFORE INSERT ON bids
  FOR EACH ROW EXECUTE FUNCTION gd_bid_server_time();
--> statement-breakpoint

-- 3. Audit log is append-only.
CREATE OR REPLACE FUNCTION gd_forbid_audit_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs are append-only' USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_logs_append_only ON audit_logs;
--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION gd_forbid_audit_changes();
--> statement-breakpoint

-- 4. Keep updated_at current.
CREATE OR REPLACE FUNCTION gd_touch_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','companies','machinery','inspections','auctions','purchase_requests','platform_settings']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I_touch ON %I', t, t);
    EXECUTE format('CREATE TRIGGER %I_touch BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION gd_touch_updated_at()', t, t);
  END LOOP;
END $$;
