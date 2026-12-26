-- 0049 — Access review states (D3, Dec 2026). A pending request may now move requested → in_review ⇄ needs_info, and
-- any pending state → approved | declined | cancelled | expired. Nothing the creator asked for (or the points held)
-- ever changes; review_started_* is set once. An approved request may still be marked completed once (unchanged).
-- Request messages are append-only (erased only by the cascade with their request).
CREATE OR REPLACE FUNCTION public.access_requests_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('creatorco.erasure', true) = 'on' THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'access_requests are erased only with the brand-opportunities consent' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.opportunity_id IS DISTINCT FROM OLD.opportunity_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.creator_id IS DISTINCT FROM OLD.creator_id
    OR NEW.points_held IS DISTINCT FROM OLD.points_held
    OR NEW.tier_at_request IS DISTINCT FROM OLD.tier_at_request
    OR NEW.note IS DISTINCT FROM OLD.note
    OR NEW.consent_receipt_id IS DISTINCT FROM OLD.consent_receipt_id
    OR NEW.requested_at IS DISTINCT FROM OLD.requested_at
    OR (OLD.review_started_at IS NOT NULL AND (NEW.review_started_at IS DISTINCT FROM OLD.review_started_at
      OR NEW.review_started_by IS DISTINCT FROM OLD.review_started_by)) THEN
    RAISE EXCEPTION 'access request % may not change what was requested', OLD.id USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.status = 'approved' AND OLD.completed_at IS NULL AND NEW.completed_at IS NOT NULL THEN
    IF NEW.status IS DISTINCT FROM OLD.status
      OR NEW.decided_by IS DISTINCT FROM OLD.decided_by
      OR NEW.decided_at IS DISTINCT FROM OLD.decided_at
      OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason
      OR NEW.closed_at IS DISTINCT FROM OLD.closed_at
      OR NEW.review_started_at IS DISTINCT FROM OLD.review_started_at THEN
      RAISE EXCEPTION 'access request % may only be marked completed', OLD.id USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status NOT IN ('requested', 'in_review', 'needs_info') THEN
    RAISE EXCEPTION 'access request % is closed (%)', OLD.id, OLD.status USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.completed_at IS NOT NULL OR NOT (
    (OLD.status = 'requested' AND NEW.status IN ('in_review', 'approved', 'declined', 'cancelled', 'expired'))
    OR (OLD.status = 'in_review' AND NEW.status IN ('needs_info', 'approved', 'declined', 'cancelled', 'expired'))
    OR (OLD.status = 'needs_info' AND NEW.status IN ('in_review', 'approved', 'declined', 'cancelled', 'expired'))
  ) THEN
    RAISE EXCEPTION 'access request % may not move from % to %', OLD.id, OLD.status, NEW.status USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER access_request_messages_append_only BEFORE UPDATE OR DELETE ON public.access_request_messages
  FOR EACH ROW WHEN (pg_trigger_depth() = 0) EXECUTE FUNCTION public.append_only_except_erasure();
