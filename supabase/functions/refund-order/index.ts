import { adminClient, corsHeaders, json } from '../_shared/paymentRuntime.ts';
import { UUID } from '../_shared/paymentSafety.ts';
import { refundMolliePayment, RefundUncertain } from '../_shared/mollieRefund.ts';

// Admin-only: returns a Mollie payment, blocks the order's valid tickets and records the refund.
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Bitte POST verwenden.' }, 405);
  try {
    const admin = adminClient();
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Nicht angemeldet.' }, 401);
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return json({ error: 'Nicht angemeldet.' }, 401);
    // Checked on every call, so a withdrawn admin role takes effect immediately.
    const { data: role, error: roleError } = await admin.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle();
    if (roleError) return json({ error: 'Berechtigung konnte nicht geprüft werden.' }, 503);
    if (!role) return json({ error: 'Keine Berechtigung für Erstattungen.' }, 403);

    const raw = await req.text();
    if (raw.length > 2048) return json({ error: 'Ungültige Anfrage.' }, 400);
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return json({ error: 'Ungültige Anfrage.' }, 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['order_id', 'mode', 'reason'].includes(k))) return json({ error: 'Ungültige Anfrage.' }, 400);
    const { order_id, mode, reason } = body;
    if (typeof order_id !== 'string' || !UUID.test(order_id)) return json({ error: 'Ungültige Bestellung.' }, 400);
    if (mode !== 'full' && mode !== 'without_fees') return json({ error: 'Ungültige Erstattungsart.' }, 400);
    if (reason !== undefined && (typeof reason !== 'string' || reason.length > 300)) return json({ error: 'Grund ist zu lang (max. 300 Zeichen).' }, 400);

    const { data: started, error: beginError } = await admin.rpc('begin_order_refund', { p_order: order_id, p_actor: user.id, p_mode: mode, p_reason: reason ?? null });
    if (beginError) {
      if (beginError.code === 'P0001') return json({ ok: false, status: 'rejected', message: beginError.message });
      console.error('Refund start failed', beginError.code);
      return json({ error: 'Erstattung konnte nicht gestartet werden.' }, 500);
    }
    let outcome;
    try {
      outcome = await refundMolliePayment({ paymentId: started.payment_id, orderId: started.order_id, refundId: started.refund_id, amountMinor: Number(started.amount_minor), currency: started.currency }, Deno.env.get('MOLLIE_API_KEY'));
    } catch (e) {
      if (!(e instanceof RefundUncertain)) throw e;
      console.warn('Refund outcome uncertain');
      return json({ ok: false, status: 'uncertain', message: 'Mollie hat nicht eindeutig geantwortet. Es wurde nichts doppelt ausgezahlt – bitte „Erneut prüfen" drücken.' });
    }
    if (outcome.outcome === 'rejected') {
      const { error: failError } = await admin.rpc('fail_order_refund', { p_refund: started.refund_id, p_code: outcome.code });
      if (failError) console.error('Refund failure note not saved', failError.code);
      console.warn('Refund rejected', outcome.code);
      return json({ ok: false, status: 'rejected', message: outcome.code === 'amount_not_available' ? 'Bei Mollie ist für diese Zahlung nicht mehr genug erstattbar (evtl. schon dort erstattet).' : 'Mollie hat die Erstattung abgelehnt. Es wurde kein Geld zurückgegeben und kein Ticket gesperrt.' });
    }
    const { data: done, error: completeError } = await admin.rpc('complete_order_refund', { p_refund: started.refund_id, p_provider_refund_id: outcome.providerRefundId, p_provider_status: outcome.providerStatus });
    if (completeError) {
      console.error('Refund created but not recorded', completeError.code);
      return json({ ok: false, status: 'uncertain', message: 'Das Geld ist bei Mollie zurückgegeben, der Vermerk fehlt aber noch – bitte „Erneut prüfen" drücken.' });
    }
    return json({ ok: true, status: 'refunded', amount_minor: Number(done.amount_minor), currency: done.currency, cancelled_tickets: Number(done.cancelled_tickets) });
  } catch {
    console.error('Refund unavailable');
    return json({ error: 'Erstattung ist gerade nicht möglich.' }, 500);
  }
});
