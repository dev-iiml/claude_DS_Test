-- 0051 — Erasure window (Dec 2026). Erasure requests are still never deleted. Allowed changes: deferred → completed,
-- scheduled → completed (the window ended), scheduled → deferred (a retention hold applied when the window ended).
-- erase_after never changes.
CREATE OR REPLACE FUNCTION public.data_erasure_requests_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'data_erasure_requests rows cannot be deleted' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT ((OLD.status = 'deferred' AND NEW.status = 'completed')
       OR (OLD.status = 'scheduled' AND NEW.status IN ('completed', 'deferred')))
     OR NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.withdrawal_id IS DISTINCT FROM OLD.withdrawal_id OR NEW.scope IS DISTINCT FROM OLD.scope
     OR NEW.requested_at IS DISTINCT FROM OLD.requested_at OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.erase_after IS DISTINCT FROM OLD.erase_after THEN
    RAISE EXCEPTION 'data_erasure_requests may only move from deferred or scheduled to completed (or scheduled to deferred)' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
