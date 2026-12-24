-- Append-only enforcement for custody_events and ledger_entries.
-- Two layers of defense in depth:
--   1. Revoke UPDATE and DELETE from PUBLIC and the runtime `app` role, granting
--      only column-level write-once updates for anchoring columns.
--   2. BEFORE UPDATE OR DELETE PL/pgSQL triggers that fire even for superusers.

REVOKE UPDATE, DELETE ON TABLE "custody_events" FROM PUBLIC;
REVOKE UPDATE, DELETE ON TABLE "ledger_entries" FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app') THEN
    REVOKE UPDATE, DELETE ON TABLE "custody_events" FROM app;
    REVOKE UPDATE, DELETE ON TABLE "ledger_entries" FROM app;
    GRANT SELECT, INSERT ON TABLE "custody_events" TO app;
    GRANT UPDATE ("merkle_root") ON TABLE "custody_events" TO app;
    GRANT SELECT, INSERT ON TABLE "ledger_entries" TO app;
    GRANT UPDATE ("anchor_id") ON TABLE "ledger_entries" TO app;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION enforce_custody_events_append_only()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'custody_events is append-only: DELETE is prohibited';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.merkle_root IS NULL
       AND NEW.merkle_root IS NOT NULL
       AND NEW.id IS NOT DISTINCT FROM OLD.id
       AND NEW.batch_id IS NOT DISTINCT FROM OLD.batch_id
       AND NEW.type IS NOT DISTINCT FROM OLD.type
       AND NEW.actor_user_id IS NOT DISTINCT FROM OLD.actor_user_id
       AND NEW.actor_org_id IS NOT DISTINCT FROM OLD.actor_org_id
       AND NEW.from_status IS NOT DISTINCT FROM OLD.from_status
       AND NEW.to_status IS NOT DISTINCT FROM OLD.to_status
       AND NEW.location_text IS NOT DISTINCT FROM OLD.location_text
       AND NEW.latitude IS NOT DISTINCT FROM OLD.latitude
       AND NEW.longitude IS NOT DISTINCT FROM OLD.longitude
       AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata
       AND NEW.seq IS NOT DISTINCT FROM OLD.seq
       AND NEW.hash IS NOT DISTINCT FROM OLD.hash
       AND NEW.prev_hash IS NOT DISTINCT FROM OLD.prev_hash
       AND NEW.occurred_at IS NOT DISTINCT FROM OLD.occurred_at
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'custody_events is append-only: only a one-time NULL to value update on merkle_root is allowed';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_custody_events_append_only ON "custody_events";
CREATE TRIGGER trg_custody_events_append_only
BEFORE UPDATE OR DELETE ON "custody_events"
FOR EACH ROW
EXECUTE FUNCTION enforce_custody_events_append_only();

CREATE OR REPLACE FUNCTION enforce_ledger_entries_append_only()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'ledger_entries is append-only: DELETE is prohibited';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.anchor_id IS NULL
       AND NEW.anchor_id IS NOT NULL
       AND NEW.id IS NOT DISTINCT FROM OLD.id
       AND NEW.event_id IS NOT DISTINCT FROM OLD.event_id
       AND NEW.batch_id IS NOT DISTINCT FROM OLD.batch_id
       AND NEW.payload_hash IS NOT DISTINCT FROM OLD.payload_hash
       AND NEW.leaf_index IS NOT DISTINCT FROM OLD.leaf_index
       AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'ledger_entries is append-only: only a one-time NULL to value update on anchor_id is allowed';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_entries_append_only ON "ledger_entries";
CREATE TRIGGER trg_ledger_entries_append_only
BEFORE UPDATE OR DELETE ON "ledger_entries"
FOR EACH ROW
EXECUTE FUNCTION enforce_ledger_entries_append_only();
