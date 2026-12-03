import { adminClient, corsHeaders, json } from '../_shared/paymentRuntime.ts';
import { UUID } from '../_shared/paymentSafety.ts';
import { runRefund } from './flow.ts';

// Admin-only: asks Mollie to return a payment. Tickets are blocked and the refund is noted on the
// order only once Mollie reports the refund as finally 'refunded'; a check only reads.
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
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['order_id', 'mode', 'reason', 'check_only'].includes(k))) return json({ error: 'Ungültige Anfrage.' }, 400);
    const { order_id, mode, reason, check_only } = body;
    if (typeof order_id !== 'string' || !UUID.test(order_id)) return json({ error: 'Ungültige Bestellung.' }, 400);
    if (check_only !== undefined && typeof check_only !== 'boolean') return json({ error: 'Ungültige Anfrage.' }, 400);
    // Checking an open refund takes no amount: it can only read, never start a payout.
    if (check_only === true ? (mode !== undefined || reason !== undefined) : (mode !== 'full' && mode !== 'without_fees')) return json({ error: 'Ungültige Erstattungsart.' }, 400);
    if (reason !== undefined && (typeof reason !== 'string' || reason.length > 300)) return json({ error: 'Grund ist zu lang (max. 300 Zeichen).' }, 400);

    const rpc = (name: string, args: Record<string, unknown>) => admin.rpc(name, args);
    return json(await runRefund({ orderId: order_id, actorId: user.id, checkOnly: check_only === true, mode: mode as string | undefined, reason: (reason as string | undefined) ?? null },
      { rpc, key: Deno.env.get('MOLLIE_API_KEY'), log: note => console.warn(note) }));
  } catch {
    console.error('Refund unavailable');
    return json({ error: 'Erstattung ist gerade nicht möglich.' }, 500);
  }
});
