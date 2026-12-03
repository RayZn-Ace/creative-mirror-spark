-- PENDING, NOT APPLIED: reviewed repository change only. Apply verbatim as the next migration
-- BEFORE the refund-order function of the same commit is deployed (it calls the new RPCs first,
-- so either order of rollout fails closed and never pays out).
--
-- A refund is final only when Mollie itself reports status 'refunded' for the refund that belongs
-- to this order, payment, amount and currency. Until then the provider id/status are stored,
-- tickets stay valid and the order carries no refund note.
ALTER TABLE public.order_refunds ADD COLUMN provider_checked_at timestamptz;
CREATE UNIQUE INDEX order_refunds_provider_refund_id_key ON public.order_refunds (provider_refund_id) WHERE provider_refund_id IS NOT NULL;
-- NOT VALID: binds every new or changed row without rewriting history; older rows stay for manual review.
-- IS TRUE: a CHECK passes on SQL NULL, so a missing provider status must count as "not confirmed".
ALTER TABLE public.order_refunds ADD CONSTRAINT order_refunds_final_needs_provider_refunded
  CHECK ((status <> 'refunded' OR (provider_status = 'refunded' AND provider_refund_id IS NOT NULL AND completed_at IS NOT NULL)) IS TRUE) NOT VALID;
ALTER TABLE public.order_refunds ADD CONSTRAINT order_refunds_tickets_blocked_only_when_final
  CHECK ((status = 'refunded' OR cancelled_ticket_ids = '{}') IS TRUE) NOT VALID;

-- The refund note on an order is written once and only next to a provider-confirmed refund record.
CREATE FUNCTION public.guard_order_refund_note() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF (NEW.refund_status, NEW.refunded_at, NEW.refunded_amount_minor) IS NOT DISTINCT FROM (OLD.refund_status, OLD.refunded_at, OLD.refunded_amount_minor) THEN RETURN NEW; END IF;
  IF OLD.refund_status IS NOT NULL OR OLD.refunded_at IS NOT NULL OR OLD.refunded_amount_minor IS NOT NULL THEN RAISE EXCEPTION 'Der Erstattungsvermerk kann nicht geändert werden.'; END IF;
  IF NEW.refund_status IS DISTINCT FROM 'refunded' OR NEW.refunded_at IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.order_refunds r WHERE r.order_id = NEW.id AND r.status = 'refunded' AND r.provider_status = 'refunded'
      AND r.provider_refund_id IS NOT NULL AND r.provider_payment_id = NEW.mollie_payment_id
      AND r.amount_minor = NEW.refunded_amount_minor AND r.currency = upper(NEW.currency)
  ) THEN RAISE EXCEPTION 'Erstattungsvermerk nur mit bestätigter Erstattung möglich.'; END IF;
  RETURN NEW;
END; $function$;
CREATE TRIGGER guard_order_refund_note BEFORE UPDATE OF refund_status, refunded_at, refunded_amount_minor ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_refund_note();

-- Starts a new refund only. An open refund is never resumed here, so a second click cannot pay out.
CREATE FUNCTION public.start_order_refund(p_order uuid, p_actor uuid, p_mode text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE o public.orders; r public.order_refunds; total bigint; fees bigint; amt bigint;
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN RAISE EXCEPTION 'Keine Berechtigung für Erstattungen.'; END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('full','without_fees') THEN RAISE EXCEPTION 'Ungültige Erstattungsart.'; END IF;
  SELECT * INTO o FROM public.orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bestellung nicht gefunden.'; END IF;
  SELECT * INTO r FROM public.order_refunds WHERE order_id = o.id AND status <> 'failed';
  IF FOUND AND r.status <> 'refunded' THEN RAISE EXCEPTION 'Für diese Bestellung läuft bereits eine Erstattung – bitte „Erstattung prüfen“ nutzen.'; END IF;
  IF FOUND OR o.refund_status IS NOT NULL THEN RAISE EXCEPTION 'Diese Bestellung wurde bereits erstattet.'; END IF;
  IF o.status <> 'paid' OR o.payment_reconciliation_required THEN RAISE EXCEPTION 'Nur bezahlte, abgeglichene Bestellungen können erstattet werden.'; END IF;
  IF coalesce(o.payment_provider, 'mollie') <> 'mollie' OR o.mollie_payment_id IS NULL THEN RAISE EXCEPTION 'Diese Bestellung wurde nicht über Mollie bezahlt.'; END IF;
  total := coalesce(o.provider_amount_minor, CASE WHEN upper(o.currency) = 'EUR' THEN round(o.total_amount * 100)::bigint END);
  IF total IS NULL OR total <= 0 THEN RAISE EXCEPTION 'Für diese Bestellung gibt es keinen erstattbaren Betrag.'; END IF;
  fees := round(coalesce(o.service_fee, 0) * 100)::bigint + round(coalesce(o.insurance_fee, 0) * 100)::bigint;
  amt := CASE WHEN p_mode = 'full' THEN total ELSE total - fees END;
  IF amt <= 0 OR amt > total THEN RAISE EXCEPTION 'Für diese Bestellung gibt es keinen erstattbaren Betrag.'; END IF;
  INSERT INTO public.order_refunds(order_id, provider_payment_id, amount_minor, currency, mode, reason, requested_by)
  VALUES (o.id, o.mollie_payment_id, amt, upper(o.currency), p_mode, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), p_actor)
  RETURNING * INTO r;
  RETURN jsonb_build_object('refund_id', r.id, 'order_id', r.order_id, 'payment_id', r.provider_payment_id, 'amount_minor', r.amount_minor, 'currency', r.currency, 'mode', r.mode);
END; $function$;

-- Read-only lookup for the admin check: never creates or changes a refund.
CREATE FUNCTION public.open_order_refund(p_order uuid, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.order_refunds;
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN RAISE EXCEPTION 'Keine Berechtigung für Erstattungen.'; END IF;
  SELECT * INTO r FROM public.order_refunds WHERE order_id = p_order AND status <> 'failed';
  IF NOT FOUND THEN RETURN jsonb_build_object('state', 'none'); END IF;
  RETURN jsonb_build_object('state', r.status, 'refund_id', r.id, 'order_id', r.order_id, 'payment_id', r.provider_payment_id, 'amount_minor', r.amount_minor,
    'currency', r.currency, 'provider_refund_id', r.provider_refund_id, 'provider_status', r.provider_status,
    'cancelled_tickets', coalesce(array_length(r.cancelled_ticket_ids, 1), 0));
END; $function$;

-- Single write path for what Mollie reported about a refund. Finalises (blocks valid tickets, notes
-- the order) only for the provider status 'refunded' and only when refund, payment, amount and
-- currency belong to this record.
CREATE FUNCTION public.record_order_refund_state(p_refund uuid, p_provider_refund_id text, p_provider_status text, p_payment_id text, p_amount_minor bigint, p_currency text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.order_refunds; o public.orders; oid uuid; ids uuid[]; ts timestamptz := now();
BEGIN
  SELECT order_id INTO oid FROM public.order_refunds WHERE id = p_refund;
  IF oid IS NULL THEN RAISE EXCEPTION 'Erstattung nicht gefunden.'; END IF;
  SELECT * INTO o FROM public.orders WHERE id = oid FOR UPDATE;
  SELECT * INTO r FROM public.order_refunds WHERE id = p_refund FOR UPDATE;
  IF p_provider_refund_id IS NULL OR p_provider_refund_id !~ '^re_[A-Za-z0-9]+$'
     OR p_payment_id IS DISTINCT FROM r.provider_payment_id OR o.mollie_payment_id IS DISTINCT FROM r.provider_payment_id
     OR coalesce(o.payment_provider, 'mollie') <> 'mollie'
     OR p_amount_minor IS DISTINCT FROM r.amount_minor OR upper(coalesce(p_currency, '')) <> r.currency
     OR (r.provider_refund_id IS NOT NULL AND r.provider_refund_id <> p_provider_refund_id)
     OR EXISTS (SELECT 1 FROM public.order_refunds x WHERE x.provider_refund_id = p_provider_refund_id AND x.id <> r.id)
  THEN RAISE EXCEPTION 'Erstattung passt nicht zur Bestellung.'; END IF;
  IF r.status = 'refunded' THEN
    RETURN jsonb_build_object('state', 'refunded', 'order_id', oid, 'amount_minor', r.amount_minor, 'currency', r.currency, 'cancelled_tickets', coalesce(array_length(r.cancelled_ticket_ids, 1), 0), 'already_completed', true);
  END IF;
  IF r.status <> 'requested' THEN RAISE EXCEPTION 'Erstattung kann nicht fortgesetzt werden.'; END IF;
  IF p_provider_status = 'refunded' THEN
    -- Used tickets keep their entry record; only still-valid tickets are blocked.
    WITH blocked AS (UPDATE public.tickets SET status = 'cancelled' WHERE order_id = oid AND status = 'valid' RETURNING id)
    SELECT coalesce(array_agg(id), '{}') INTO ids FROM blocked;
    UPDATE public.order_refunds SET status = 'refunded', provider_refund_id = p_provider_refund_id, provider_status = 'refunded', cancelled_ticket_ids = ids, completed_at = ts, provider_checked_at = ts WHERE id = r.id;
    UPDATE public.orders SET refund_status = 'refunded', refunded_at = ts, refunded_amount_minor = r.amount_minor WHERE id = oid;
    RETURN jsonb_build_object('state', 'refunded', 'order_id', oid, 'amount_minor', r.amount_minor, 'currency', r.currency, 'cancelled_tickets', coalesce(array_length(ids, 1), 0), 'already_completed', false);
  ELSIF p_provider_status IN ('failed', 'canceled') THEN
    UPDATE public.order_refunds SET status = 'failed', failure_code = 'provider_' || p_provider_status, provider_refund_id = p_provider_refund_id, provider_status = p_provider_status, completed_at = ts, provider_checked_at = ts WHERE id = r.id;
    RETURN jsonb_build_object('state', 'failed', 'order_id', oid, 'provider_status', p_provider_status);
  ELSIF p_provider_status IN ('queued', 'pending', 'processing') THEN
    UPDATE public.order_refunds SET provider_refund_id = p_provider_refund_id, provider_status = p_provider_status, provider_checked_at = ts WHERE id = r.id;
    RETURN jsonb_build_object('state', 'pending', 'order_id', oid, 'provider_status', p_provider_status);
  END IF;
  -- Anything Mollie does not document: remember the id, decide nothing.
  UPDATE public.order_refunds SET provider_refund_id = p_provider_refund_id, provider_status = 'unknown', provider_checked_at = ts WHERE id = r.id;
  RETURN jsonb_build_object('state', 'unknown', 'order_id', oid);
END; $function$;

-- Closes an attempt only for an explicit refusal: Mollie answered the payout request with a
-- refusal, or the request was never sent. Elapsed time, a timeout or "not found at Mollie" are no
-- such proof and never close an attempt, so they can never free the order for a second payout.
CREATE OR REPLACE FUNCTION public.fail_order_refund(p_refund uuid, p_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE n int;
BEGIN
  UPDATE public.order_refunds SET status = 'failed', failure_code = p_code, completed_at = now()
  WHERE id = p_refund AND status = 'requested' AND provider_refund_id IS NULL
    AND p_code IN ('invalid_request', 'payment_mismatch', 'payment_not_paid', 'amount_not_available', 'mollie_400', 'mollie_404', 'mollie_422');
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END; $function$;

-- Retired entry points: they finalised on acceptance or resumed with a new payout request.
CREATE OR REPLACE FUNCTION public.begin_order_refund(p_order uuid, p_actor uuid, p_mode text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN RAISE EXCEPTION 'Dieser Erstattungsweg ist abgeschaltet. Bitte die Seite neu laden.'; END; $function$;
CREATE OR REPLACE FUNCTION public.complete_order_refund(p_refund uuid, p_provider_refund_id text, p_provider_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN RAISE EXCEPTION 'Dieser Erstattungsweg ist abgeschaltet. Bitte die Seite neu laden.'; END; $function$;
COMMENT ON FUNCTION public.begin_order_refund(uuid, uuid, text, text) IS 'DEPRECATED: replaced by start_order_refund / open_order_refund';
COMMENT ON FUNCTION public.complete_order_refund(uuid, text, text) IS 'DEPRECATED: replaced by record_order_refund_state';

REVOKE ALL ON FUNCTION public.guard_order_refund_note() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_order_refund(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.open_order_refund(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_order_refund_state(uuid, text, text, text, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_order_refund(uuid, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.open_order_refund(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_order_refund_state(uuid, text, text, text, bigint, text) TO service_role;
