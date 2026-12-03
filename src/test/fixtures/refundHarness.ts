// Shared by the refund regressions: an isolated in-memory PostgreSQL with exactly the repository
// migrations plus the pending refund change, and a synthetic Mollie. Nothing reaches Cloud or Mollie.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import type { Rpc } from '../../../supabase/functions/refund-order/flow';

export const event = '11111111-1111-4111-8111-111111111111', cat = '22222222-2222-4222-8222-222222222222';
export const admin = '66666666-6666-4666-8666-666666666666', stranger = '55555555-5555-4555-8555-555555555555';
export const PENDING_SQL = new URL('../../../drizzle/pending/refund_final_provider_state.sql', import.meta.url);

export async function createRefundDb() {
  const db = new PGlite();
  await db.exec(readFileSync(new URL('./security.sql', import.meta.url), 'utf8'));
  await db.exec(`CREATE SCHEMA cron; CREATE TABLE cron.fixture_job(id bigint primary key,active boolean); INSERT INTO cron.fixture_job VALUES(1,false);
    CREATE FUNCTION cron.alter_job(job_id bigint,active boolean) RETURNS void LANGUAGE sql AS $$ UPDATE cron.fixture_job SET active=$2 WHERE id=$1 $$;`);
  const dir = new URL('../../../drizzle/migrations/', import.meta.url);
  // 0016 only changes public form/tracking policies on tables this fixture does not contain (own test: publicInsertPolicies).
  const names = readdirSync(dir).filter(name => /^\d{4}_.*\.sql$/.test(name)).sort().filter(name => name >= '0002' && name < '0016');
  for (const name of names) {
    // Reproduce inherited hosted default grants before the explicit least-privilege migration.
    if (/private_order_refund_grants/.test(name)) await db.exec('GRANT ALL ON order_refunds TO anon,authenticated');
    await db.exec(readFileSync(new URL(name, dir), 'utf8'));
  }
  await db.exec(readFileSync(PENDING_SQL, 'utf8'));
  return db;
}
export async function resetRefundDb(db: PGlite) {
  await db.exec('RESET ROLE; RESET request.jwt.claim.sub; TRUNCATE order_refunds,events,ticket_categories,orders,tickets,coupons,user_roles');
  await db.query("INSERT INTO events(id,title,date,status,is_16plus) VALUES($1,'Fixture',CURRENT_DATE+7,'published',true)", [event]);
  await db.query("INSERT INTO ticket_categories(id,event_id,name,price,group_size,max_capacity) VALUES($1,$2,'Fixture',12.90,1,2)", [cat, event]);
  await db.query("INSERT INTO user_roles(user_id,role) VALUES($1,'admin')", [admin]);
}
// 2 tickets à 12,90 + 2,49 Gebühr + 1,00 Ticketschutz = 29,29
export async function paidOrder(db: PGlite, extra = "'paid','mollie','tr_fixture'") {
  return (await db.query<{ id: string }>(`INSERT INTO orders(email,name,event_id,items,total_amount,service_fee,insurance_fee,currency,provider_amount_minor,status,payment_provider,mollie_payment_id,paid_at)
    VALUES('fixture@example.invalid','Fixture',$1,$2,29.29,2.49,1.00,'EUR',2929,${extra},now()) RETURNING id`, [event, JSON.stringify([{ ticketId: cat, quantity: 2, group_size: 1 }])])).rows[0].id;
}
/** One still-valid ticket (QR1) and one already used at the door (QR2). */
export async function withTickets(db: PGlite) {
  const id = await paidOrder(db);
  await db.query("INSERT INTO tickets(order_id,event_id,ticket_category_id,holder_email,qr_code,status) VALUES($1,$2,$3,'fixture@example.invalid','QR1','valid'),($1,$2,$3,'fixture@example.invalid','QR2','checked_in')", [id, event, cat]);
  return id;
}
const CASTS: Record<string, Record<string, string>> = {
  start_order_refund: { p_order: 'uuid', p_actor: 'uuid', p_mode: 'text', p_reason: 'text' },
  open_order_refund: { p_order: 'uuid', p_actor: 'uuid' },
  record_order_refund_state: { p_refund: 'uuid', p_provider_refund_id: 'text', p_provider_status: 'text', p_payment_id: 'text', p_amount_minor: 'bigint', p_currency: 'text' },
  fail_order_refund: { p_refund: 'uuid', p_code: 'text' },
  begin_order_refund: { p_order: 'uuid', p_actor: 'uuid', p_mode: 'text', p_reason: 'text' },
  complete_order_refund: { p_refund: 'uuid', p_provider_refund_id: 'text', p_provider_status: 'text' },
};
/** Same shape as supabase.rpc: a database error comes back as { error }, never as a throw. */
export const rpcFor = (db: PGlite): Rpc => async (name, args) => {
  const keys = Object.keys(CASTS[name]);
  try {
    const result = await db.query<{ r: any }>(`SELECT ${name}(${keys.map((key, i) => `${key} => $${i + 1}::${CASTS[name][key]}`).join(',')}) r`, keys.map(key => args[key] ?? null));
    return { data: result.rows[0].r, error: null };
  } catch (e: any) { return { data: null, error: { code: e.code, message: e.message } }; }
};

/** Synthetic Mollie: one paid payment, refunds created by POST, status set by the test. */
export function fakeMollie(orderId: string, paymentId = 'tr_fixture') {
  const state = {
    posts: 0, reads: 0, refunds: [] as any[], createStatus: 'queued',
    /** 'lost' = created but the answer never arrives; 'never' = timeout before Mollie created anything. */
    post: 'ok' as 'ok' | 'lost' | 'never' | 'refuse', offline: false,
    /** Mollie holds the refund but does not show it yet: empty list, 404 for the single refund. */
    hidden: false,
    payment: { id: paymentId, status: 'paid', metadata: { order_id: orderId }, amount: { value: '29.29', currency: 'EUR' }, amountRemaining: { value: '29.29', currency: 'EUR' } } as any,
  };
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const request = (async (url: string, init?: RequestInit) => {
    if (state.offline) throw new Error('offline');
    const path = String(url).replace('https://api.mollie.com/v2', '');
    if (init?.method === 'POST') {
      state.posts++;
      if (state.post === 'never') throw new Error('timeout');
      if (state.post === 'refuse') return answer({}, 422);
      const body = JSON.parse(String(init.body));
      const refund = { id: `re_fixture${state.refunds.length + 1}`, paymentId, status: state.createStatus, amount: body.amount, metadata: body.metadata };
      state.refunds.push(refund);
      if (state.post === 'lost') throw new Error('timeout');
      return answer(refund, 201);
    }
    if (init?.method && init.method !== 'GET') throw new Error('unexpected method');
    state.reads++;
    if (path === `/payments/${paymentId}`) return answer(state.payment);
    if (path === `/payments/${paymentId}/refunds?limit=250`) return answer({ _embedded: { refunds: state.hidden ? [] : state.refunds }, _links: {} });
    const found = !state.hidden && state.refunds.find(refund => path === `/payments/${paymentId}/refunds/${refund.id}`);
    return found ? answer(found) : answer({}, 404);
  }) as unknown as typeof fetch;
  return { state, request };
}
