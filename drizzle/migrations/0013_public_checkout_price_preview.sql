-- Read-only price preview for the public ticket widget. Mirrors the pricing
-- rules of reserve_ticket_order (database prices, coupon checks, fee and
-- ticket protection) without reserving seats, counting coupon uses or
-- exposing coupon ids, usage counts or other codes.
CREATE OR REPLACE FUNCTION public.preview_checkout_total(p_event uuid, p_items jsonb, p_code text DEFAULT NULL, p_insurance boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.events; c public.ticket_categories; cp public.coupons; i jsonb; qty int; pending int;
 subtotal numeric := 0; discount numeric := 0; fee numeric := 0; insurance numeric := 0; total_qty int := 0;
 v_code text := upper(trim(COALESCE(p_code,''))); coupon_ok boolean := NULL; reason text := NULL; label text := NULL;
BEGIN
 IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) > 100 THEN RETURN jsonb_build_object('error','Ungültige Auswahl.'); END IF;
 SELECT * INTO e FROM public.events WHERE id = p_event AND status = 'published';
 IF NOT FOUND THEN RETURN jsonb_build_object('error','Veranstaltung nicht verfügbar.'); END IF;
 IF (SELECT count(DISTINCT x->>'ticketId') FROM jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items) THEN RETURN jsonb_build_object('error','Ungültige Auswahl.'); END IF;
 BEGIN
  FOR i IN SELECT * FROM jsonb_array_elements(p_items) LOOP
   qty := (i->>'quantity')::int;
   IF qty IS NULL OR qty NOT BETWEEN 1 AND 99 THEN RETURN jsonb_build_object('error','Ungültige Auswahl.'); END IF;
   SELECT * INTO c FROM public.ticket_categories WHERE id = (i->>'ticketId')::uuid AND event_id = e.id AND internal_only IS NOT TRUE;
   IF NOT FOUND OR c.price < 0 THEN RETURN jsonb_build_object('error','Ticketkategorie nicht verfügbar.'); END IF;
   subtotal := subtotal + round(c.price,2) * qty; total_qty := total_qty + qty;
  END LOOP;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RETURN jsonb_build_object('error','Ungültige Auswahl.');
 END;
 IF v_code <> '' THEN
  IF length(v_code) > 30 THEN coupon_ok := false; reason := 'Gutschein nicht gültig.';
  ELSE
   SELECT * INTO cp FROM public.coupons WHERE coupons.code = v_code AND active = true;
   IF NOT FOUND OR (cp.event_id IS NOT NULL AND cp.event_id <> e.id) OR (cp.valid_from IS NOT NULL AND cp.valid_from > now()) OR (cp.valid_until IS NOT NULL AND cp.valid_until < now()) THEN
    coupon_ok := false; reason := 'Gutschein nicht gültig.';
   ELSE
    SELECT count(*) INTO pending FROM public.orders WHERE coupon_id = cp.id AND status = 'pending' AND (reservation_expires_at IS NULL OR reservation_expires_at > now());
    IF cp.max_uses > 0 AND cp.used_count + pending >= cp.max_uses THEN coupon_ok := false; reason := 'Gutschein ausgeschöpft.';
    ELSIF total_qty > 0 AND COALESCE(cp.min_order_amount,0) > subtotal THEN coupon_ok := false; reason := 'Mindestbestellwert nicht erreicht.';
    ELSE
     coupon_ok := true;
     label := CASE WHEN cp.discount_type = 'percentage' THEN rtrim(rtrim(cp.discount_value::text,'0'),'.') || ' %' ELSE NULL END;
     discount := LEAST(subtotal, GREATEST(0, CASE WHEN cp.discount_type = 'percentage' THEN round(subtotal*cp.discount_value/100,2) ELSE cp.discount_value END));
    END IF;
   END IF;
  END IF;
 END IF;
 subtotal := subtotal - discount;
 IF total_qty > 0 AND e.service_fee_enabled IS TRUE AND e.service_fee_value > 0 THEN fee := CASE WHEN e.service_fee_type='percentage' THEN round(subtotal*e.service_fee_value/100,2) WHEN e.service_fee_mode='per_ticket' THEN round(e.service_fee_value*total_qty,2) ELSE round(e.service_fee_value,2) END; END IF;
 IF p_insurance IS TRUE AND e.insurance_enabled IS TRUE AND e.insurance_amount > 0 THEN insurance := round(e.insurance_amount*total_qty,2); END IF;
 RETURN jsonb_build_object('coupon_valid', coupon_ok, 'coupon_reason', reason, 'coupon_label', label,
  'ticket_total', subtotal + discount, 'discount', discount, 'service_fee', fee, 'insurance_fee', insurance, 'total', subtotal + fee + insurance);
END $$;
REVOKE ALL ON FUNCTION public.preview_checkout_total(uuid, jsonb, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_checkout_total(uuid, jsonb, text, boolean) TO anon, authenticated, service_role;