-- Admin refunds: additive audit trail. The original order/payment rows are never rewritten;
-- orders.status stays 'paid' so provider webhook replays cannot re-issue tickets.
ALTER TABLE public.orders
  ADD COLUMN refund_status text,
  ADD COLUMN refunded_at timestamptz,
  ADD COLUMN refunded_amount_minor bigint;
ALTER TABLE public.orders ADD CONSTRAINT orders_refund_status_check CHECK (refund_status IS NULL OR refund_status = 'refunded');

CREATE TABLE public.order_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  provider text NOT NULL DEFAULT 'mollie' CHECK (provider = 'mollie'),
  provider_payment_id text NOT NULL,
  provider_refund_id text,
  provider_status text,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('full','without_fees')),
  reason text,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','refunded','failed')),
  failure_code text,
  cancelled_ticket_ids uuid[] NOT NULL DEFAULT '{}',
  requested_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX order_refunds_order_id_idx ON public.order_refunds (order_id);
-- At most one open or completed refund per order; failed attempts stay as history.
CREATE UNIQUE INDEX order_refunds_one_active_per_order ON public.order_refunds (order_id) WHERE status <> 'failed';
GRANT SELECT ON public.order_refunds TO authenticated;
GRANT ALL ON public.order_refunds TO service_role;
ALTER TABLE public.order_refunds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view refunds" ON public.order_refunds FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE FUNCTION public.begin_order_refund(p_order uuid, p_actor uuid, p_mode text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE o public.orders; r public.order_refunds; total bigint; fees bigint; amt bigint; resumed boolean := false;
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN RAISE EXCEPTION 'Keine Berechtigung für Erstattungen.'; END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('full','without_fees') THEN RAISE EXCEPTION 'Ungültige Erstattungsart.'; END IF;
  SELECT * INTO o FROM public.orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bestellung nicht gefunden.'; END IF;
  SELECT * INTO r FROM public.order_refunds WHERE order_id = o.id AND status <> 'failed';
  IF FOUND THEN
    IF r.status = 'refunded' THEN RAISE EXCEPTION 'Diese Bestellung wurde bereits erstattet.'; END IF;
    resumed := true; -- same row => same provider idempotency key
  ELSE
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
  END IF;
  RETURN jsonb_build_object('refund_id', r.id, 'order_id', r.order_id, 'payment_id', r.provider_payment_id, 'amount_minor', r.amount_minor, 'currency', r.currency, 'mode', r.mode, 'resumed', resumed);
END; $function$;

CREATE FUNCTION public.complete_order_refund(p_refund uuid, p_provider_refund_id text, p_provider_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.order_refunds; oid uuid; ids uuid[];
BEGIN
  SELECT order_id INTO oid FROM public.order_refunds WHERE id = p_refund;
  IF oid IS NULL THEN RAISE EXCEPTION 'Erstattung nicht gefunden.'; END IF;
  PERFORM id FROM public.orders WHERE id = oid FOR UPDATE;
  SELECT * INTO r FROM public.order_refunds WHERE id = p_refund FOR UPDATE;
  IF r.status = 'refunded' THEN
    RETURN jsonb_build_object('order_id', oid, 'amount_minor', r.amount_minor, 'currency', r.currency, 'cancelled_tickets', coalesce(array_length(r.cancelled_ticket_ids, 1), 0), 'already_completed', true);
  END IF;
  IF r.status <> 'requested' OR p_provider_refund_id IS NULL OR p_provider_refund_id = '' THEN RAISE EXCEPTION 'Erstattung kann nicht abgeschlossen werden.'; END IF;
  -- Used tickets keep their entry record; only still-valid tickets are blocked.
  WITH blocked AS (UPDATE public.tickets SET status = 'cancelled' WHERE order_id = oid AND status = 'valid' RETURNING id)
  SELECT coalesce(array_agg(id), '{}') INTO ids FROM blocked;
  UPDATE public.order_refunds SET status = 'refunded', provider_refund_id = p_provider_refund_id, provider_status = left(p_provider_status, 40), cancelled_ticket_ids = ids, completed_at = now() WHERE id = r.id;
  UPDATE public.orders SET refund_status = 'refunded', refunded_at = now(), refunded_amount_minor = r.amount_minor WHERE id = oid;
  RETURN jsonb_build_object('order_id', oid, 'amount_minor', r.amount_minor, 'currency', r.currency, 'cancelled_tickets', coalesce(array_length(ids, 1), 0), 'already_completed', false);
END; $function$;

CREATE FUNCTION public.fail_order_refund(p_refund uuid, p_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE n int;
BEGIN
  UPDATE public.order_refunds SET status = 'failed', failure_code = left(coalesce(p_code, 'unknown'), 60), completed_at = now() WHERE id = p_refund AND status = 'requested';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END; $function$;

REVOKE ALL ON FUNCTION public.begin_order_refund(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_order_refund(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_order_refund(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_order_refund(uuid, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_order_refund(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_order_refund(uuid, text) TO service_role;