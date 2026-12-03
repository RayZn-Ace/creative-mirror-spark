// @vitest-environment node
// Database rules for refunds. Isolated PGlite: no managed Cloud data, no provider call, no mail.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
import { admin, stranger, event, cat, createRefundDb, resetRefundDb, paidOrder, withTickets, rpcFor } from './fixtures/refundHarness';
let db: PGlite;
beforeAll(async () => { db = await createRefundDb(); }, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => { await resetRefundDb(db); });
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const call = async (name: string, args: Record<string, unknown>) => { const { data, error } = await rpcFor(db)(name, args); if (error) throw new Error(error.message); return data; };
const start = (order: string, mode = 'full', actor = admin) => call('start_order_refund', { p_order: order, p_actor: actor, p_mode: mode, p_reason: 'Fixture' });
const record = (refund: string, status: string, change: Record<string, unknown> = {}) => call('record_order_refund_state', { p_refund: refund, p_provider_refund_id: 're_fixture', p_provider_status: status, p_payment_id: 'tr_fixture', p_amount_minor: 2929, p_currency: 'EUR', ...change });
const tickets = async (order: string) => (await db.query<{ qr_code: string; status: string }>('SELECT qr_code,status FROM tickets WHERE order_id=$1 ORDER BY qr_code', [order])).rows.map(t => t.status);
const untouched = async (order: string) => {
  expect(await tickets(order)).toEqual(['valid', 'checked_in']);
  const o = await one<any>('SELECT status,refund_status,refunded_at,refunded_amount_minor FROM orders WHERE id=$1', [order]);
  expect(o).toEqual({ status: 'paid', refund_status: null, refunded_at: null, refunded_amount_minor: null });
};

it('full refund returns exactly the amount the provider charged', async () => {
  expect((await start(await withTickets(db))).amount_minor).toBe(2929);
});
it('refund without fees keeps service fee and ticket protection', async () => {
  expect((await start(await withTickets(db), 'without_fees')).amount_minor).toBe(2929 - 249 - 100);
});
it('only admins can start or look up a refund', async () => {
  const id = await withTickets(db);
  await expect(start(id, 'full', stranger)).rejects.toThrow(/Berechtigung/);
  await expect(call('open_order_refund', { p_order: id, p_actor: stranger })).rejects.toThrow(/Berechtigung/);
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(0);
});
it('unpaid, non-Mollie and unknown orders cannot be refunded', async () => {
  await db.exec('UPDATE ticket_categories SET max_capacity=50');
  await expect(start(await paidOrder(db, "'pending','mollie','tr_fixture'"))).rejects.toThrow(/bezahlte/);
  await expect(start(await paidOrder(db, "'paid','stripe',NULL"))).rejects.toThrow(/Mollie/);
  await expect(start(await paidOrder(db, "'paid',NULL,NULL"))).rejects.toThrow(/Mollie/);
  await expect(start('99999999-9999-4999-8999-999999999999')).rejects.toThrow(/nicht gefunden/);
  await expect(start(await withTickets(db), 'half')).rejects.toThrow(/Erstattungsart/);
});
for (const status of ['queued', 'pending', 'processing']) it(`provider status ${status} stores id and status but blocks no ticket and notes nothing`, async () => {
  const id = await withTickets(db);
  const started = await start(id);
  expect(await record(started.refund_id, status)).toMatchObject({ state: 'pending', provider_status: status });
  await untouched(id);
  const row = await one<any>('SELECT status,provider_refund_id,provider_status,completed_at,provider_checked_at,cancelled_ticket_ids FROM order_refunds WHERE id=$1', [started.refund_id]);
  expect(row).toMatchObject({ status: 'requested', provider_refund_id: 're_fixture', provider_status: status, completed_at: null, cancelled_ticket_ids: [] });
  expect(row.provider_checked_at).toBeTruthy();
  expect((await call('open_order_refund', { p_order: id, p_actor: admin }))).toMatchObject({ state: 'requested', provider_refund_id: 're_fixture', provider_status: status });
});
it('only the provider status refunded blocks valid tickets, keeps the entry record and notes the refund with a timestamp', async () => {
  const id = await withTickets(db);
  const started = await start(id);
  await record(started.refund_id, 'pending');
  const done = await record(started.refund_id, 'refunded');
  expect(done).toMatchObject({ state: 'refunded', cancelled_tickets: 1, amount_minor: 2929, currency: 'EUR', already_completed: false });
  expect(await tickets(id)).toEqual(['cancelled', 'checked_in']);
  const order = await one<any>('SELECT status,refund_status,refunded_amount_minor,refunded_at,total_amount,provider_amount_minor,mollie_payment_id FROM orders WHERE id=$1', [id]);
  expect(order.status).toBe('paid'); expect(order.refund_status).toBe('refunded');
  expect(Number(order.refunded_amount_minor)).toBe(2929); expect(order.refunded_at).toBeTruthy();
  expect(Number(order.total_amount)).toBe(29.29); expect(Number(order.provider_amount_minor)).toBe(2929); expect(order.mollie_payment_id).toBe('tr_fixture');
  const row = await one<any>('SELECT status,provider_refund_id,provider_status,provider_payment_id,requested_by,cancelled_ticket_ids,completed_at FROM order_refunds WHERE id=$1', [started.refund_id]);
  expect(row).toMatchObject({ status: 'refunded', provider_refund_id: 're_fixture', provider_status: 'refunded', provider_payment_id: 'tr_fixture', requested_by: admin });
  expect(row.cancelled_ticket_ids).toHaveLength(1); expect(row.completed_at).toEqual(order.refunded_at);
});
for (const status of ['failed', 'canceled']) it(`provider status ${status} ends the attempt, keeps valid and used tickets and allows a new attempt`, async () => {
  const id = await withTickets(db);
  const started = await start(id);
  await record(started.refund_id, 'processing');
  expect(await record(started.refund_id, status)).toMatchObject({ state: 'failed', provider_status: status });
  await untouched(id);
  expect(await one<any>('SELECT status,failure_code,provider_status FROM order_refunds WHERE id=$1', [started.refund_id])).toEqual({ status: 'failed', failure_code: `provider_${status}`, provider_status: status });
  await expect(record(started.refund_id, 'refunded')).rejects.toThrow(/nicht fortgesetzt/);
  await untouched(id);
  expect((await call('open_order_refund', { p_order: id, p_actor: admin })).state).toBe('none');
  expect((await start(id)).refund_id).not.toBe(started.refund_id);
});
for (const status of ['', 'paid', 'REFUNDED', 'refunded ', 'succeeded', null]) it(`unknown provider status ${JSON.stringify(status)} is never a success`, async () => {
  const id = await withTickets(db);
  const started = await start(id);
  expect((await record(started.refund_id, status as string)).state).toBe('unknown');
  await untouched(id);
  expect(await one<any>('SELECT status,provider_status,completed_at FROM order_refunds WHERE id=$1', [started.refund_id])).toEqual({ status: 'requested', provider_status: 'unknown', completed_at: null });
});
it('a refund that does not belong to the record is refused, whatever its status', async () => {
  const id = await withTickets(db);
  const started = await start(id);
  for (const wrong of [{ p_payment_id: 'tr_other' }, { p_amount_minor: 2928 }, { p_amount_minor: null }, { p_currency: 'CHF' }, { p_currency: null }, { p_provider_refund_id: null }, { p_provider_refund_id: 'tr_fixture' }, { p_provider_refund_id: '' }])
    await expect(record(started.refund_id, 'refunded', wrong)).rejects.toThrow(/passt nicht/);
  await record(started.refund_id, 'queued');
  await expect(record(started.refund_id, 'refunded', { p_provider_refund_id: 're_other' })).rejects.toThrow(/passt nicht/);
  // The payment of the order itself changed: the refund no longer belongs to what was paid.
  await db.query("UPDATE orders SET mollie_payment_id='tr_changed' WHERE id=$1", [id]);
  await expect(record(started.refund_id, 'refunded')).rejects.toThrow(/passt nicht/);
  await db.query("UPDATE orders SET mollie_payment_id='tr_fixture' WHERE id=$1", [id]);
  await untouched(id);
  await expect(record('99999999-9999-4999-8999-999999999999', 'refunded')).rejects.toThrow(/nicht gefunden/);
});
it('one provider refund cannot settle two orders', async () => {
  const first = await withTickets(db);
  await record((await start(first)).refund_id, 'refunded');
  await db.exec('UPDATE ticket_categories SET max_capacity=50');
  const second = await paidOrder(db);
  await expect(record((await start(second)).refund_id, 'refunded')).rejects.toThrow(/passt nicht/);
  expect((await one<any>('SELECT refund_status FROM orders WHERE id=$1', [second])).refund_status).toBeNull();
});
it('the seat goes back on sale only after the final confirmation', async () => {
  const id = await withTickets(db);
  const available = async () => Number((await one<{ available: string }>('SELECT available FROM reservation_inventory($1) WHERE ticket_category_id=$2', [event, cat])).available);
  const started = await start(id);
  await record(started.refund_id, 'pending');
  expect(await available()).toBe(0);
  await record(started.refund_id, 'refunded');
  expect(await available()).toBe(1);
});
it('an order is refunded only once and repeating the final status changes nothing', async () => {
  const id = await withTickets(db);
  const started = await start(id);
  await record(started.refund_id, 'refunded');
  const before = await one<any>('SELECT refunded_at FROM orders WHERE id=$1', [id]);
  expect(await record(started.refund_id, 'refunded')).toMatchObject({ state: 'refunded', already_completed: true, cancelled_tickets: 1 });
  // A later different answer does not reopen or rewrite the finished record.
  expect((await record(started.refund_id, 'failed')).already_completed).toBe(true);
  expect(await one<any>('SELECT refunded_at FROM orders WHERE id=$1', [id])).toEqual(before);
  expect(await tickets(id)).toEqual(['cancelled', 'checked_in']);
  await expect(start(id)).rejects.toThrow(/bereits erstattet/);
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(1);
});
it('a second start while a refund is open is refused instead of resumed with a new payout', async () => {
  const id = await withTickets(db);
  const first = await start(id, 'without_fees');
  await expect(start(id, 'full')).rejects.toThrow(/läuft bereits/);
  await record(first.refund_id, 'queued', { p_amount_minor: 2580 });
  await expect(start(id, 'full')).rejects.toThrow(/läuft bereits/);
  await expect(db.query("INSERT INTO order_refunds(order_id,provider_payment_id,amount_minor,currency,mode,requested_by) VALUES($1,'tr_fixture',1,'EUR','full',$2)", [id, admin])).rejects.toThrow();
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(1);
});
it('an attempt Mollie accepted cannot be closed as failed from outside; one it never saw can', async () => {
  const id = await withTickets(db);
  const first = await start(id);
  await record(first.refund_id, 'pending');
  expect(await call('fail_order_refund', { p_refund: first.refund_id, p_code: 'mollie_422' })).toBe(false);
  expect((await one<any>('SELECT status FROM order_refunds WHERE id=$1', [first.refund_id])).status).toBe('requested');
  await record(first.refund_id, 'canceled');
  const second = await start(id);
  expect(await call('fail_order_refund', { p_refund: second.refund_id, p_code: 'mollie_422' })).toBe(true);
  await untouched(id);
});
it('an attempt is never closed for elapsed time, a timeout or "not found": only an explicit refusal closes it', async () => {
  const id = await withTickets(db);
  const first = await start(id);
  await db.query("UPDATE order_refunds SET created_at=now()-interval '400 days' WHERE id=$1", [first.refund_id]);
  for (const code of ['not_created', 'timeout', 'not_found', 'expired', 'unknown', '', null, 'mollie_500', 'MOLLIE_422', 'mollie_422 '])
    expect(await call('fail_order_refund', { p_refund: first.refund_id, p_code: code })).toBe(false);
  expect(await one<any>('SELECT status,failure_code,completed_at FROM order_refunds WHERE id=$1', [first.refund_id])).toEqual({ status: 'requested', failure_code: null, completed_at: null });
  await expect(start(id)).rejects.toThrow(/läuft bereits/);
  expect((await call('open_order_refund', { p_order: id, p_actor: admin })).age_seconds).toBeUndefined();
  await untouched(id);
});
it('SQL NULL never passes the database lock as a confirmed refund', async () => {
  const id = await withTickets(db);
  await expect(db.query("INSERT INTO order_refunds(order_id,provider_payment_id,amount_minor,currency,mode,requested_by,status,provider_status,provider_refund_id,completed_at) VALUES($1,'tr_fixture',2929,'EUR','full',$2,'refunded',NULL,'re_forged',now())", [id, admin])).rejects.toThrow(/order_refunds_final_needs_provider_refunded/);
  const started = await start(id);
  const forged = (set: string) => db.query(`UPDATE order_refunds SET ${set} WHERE id=$1`, [started.refund_id]);
  // No provider status at all (still NULL right after the start).
  expect((await one<any>('SELECT provider_status FROM order_refunds WHERE id=$1', [started.refund_id])).provider_status).toBeNull();
  await expect(forged("status='refunded',provider_refund_id='re_forged',completed_at=now()")).rejects.toThrow(/order_refunds_final_needs_provider_refunded/);
  await expect(forged("status='refunded',provider_status=NULL,provider_refund_id='re_forged',completed_at=now()")).rejects.toThrow(/order_refunds_final_needs_provider_refunded/);
  await expect(forged("status='refunded',provider_status='refunded',provider_refund_id=NULL,completed_at=now()")).rejects.toThrow(/order_refunds_final_needs_provider_refunded/);
  await expect(forged("status='refunded',provider_status='refunded',provider_refund_id='re_forged',completed_at=NULL")).rejects.toThrow(/order_refunds_final_needs_provider_refunded/);
  // A NULL provider status handed to the single write path decides nothing either.
  expect((await record(started.refund_id, null as any)).state).toBe('unknown');
  await untouched(id);
  // The order note needs a confirmed record as well: an unconfirmed one with NULL status does not count.
  await expect(db.query("UPDATE orders SET refund_status='refunded',refunded_at=now(),refunded_amount_minor=2929 WHERE id=$1", [id])).rejects.toThrow(/bestätigter Erstattung/);
  await untouched(id);
});
it('the database itself refuses a final state without the provider confirmation', async () => {
  const id = await withTickets(db);
  const started = await start(id);
  await record(started.refund_id, 'queued');
  await expect(db.query("UPDATE order_refunds SET status='refunded',completed_at=now() WHERE id=$1", [started.refund_id])).rejects.toThrow(/order_refunds_final_needs_provider_refunded/);
  await expect(db.query("UPDATE order_refunds SET cancelled_ticket_ids=ARRAY[gen_random_uuid()] WHERE id=$1", [started.refund_id])).rejects.toThrow(/order_refunds_tickets_blocked_only_when_final/);
  await expect(db.query("UPDATE orders SET refund_status='refunded',refunded_at=now(),refunded_amount_minor=2929 WHERE id=$1", [id])).rejects.toThrow(/bestätigter Erstattung/);
  await untouched(id);
  await record(started.refund_id, 'refunded');
  await expect(db.query('UPDATE orders SET refunded_amount_minor=1 WHERE id=$1', [id])).rejects.toThrow(/nicht geändert/);
  await expect(db.query('UPDATE orders SET refund_status=NULL,refunded_at=NULL,refunded_amount_minor=NULL WHERE id=$1', [id])).rejects.toThrow(/nicht geändert/);
  // Unrelated order edits still work.
  await db.query("UPDATE orders SET name='Fixture 2' WHERE id=$1", [id]);
});
it('the retired entry points can no longer finalise or resume anything', async () => {
  const id = await withTickets(db);
  const started = await start(id);
  await expect(call('begin_order_refund', { p_order: id, p_actor: admin, p_mode: 'full', p_reason: null })).rejects.toThrow(/abgeschaltet/);
  await expect(call('complete_order_refund', { p_refund: started.refund_id, p_provider_refund_id: 're_fixture', p_provider_status: 'refunded' })).rejects.toThrow(/abgeschaltet/);
  await untouched(id);
});
it('a provider webhook replay after the refund does not issue new tickets', async () => {
  const id = await withTickets(db);
  await record((await start(id)).refund_id, 'refunded');
  await db.query("SELECT finalize_ticket_payment($1::uuid,'mollie','tr_fixture','EUR',2929::bigint,'paid',now())", [id]);
  expect(Number((await one<{ n: number }>("SELECT count(*) n FROM tickets WHERE order_id=$1 AND status='valid'", [id])).n)).toBe(0);
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM tickets WHERE order_id=$1', [id])).n)).toBe(2);
});
it('visitors and signed-in non-admins can neither run refunds nor read them', async () => {
  const id = await withTickets(db);
  const started = await start(id);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`);
    await expect(db.query('SELECT start_order_refund($1::uuid,$2::uuid,$3,$4)', [id, admin, 'full', null])).rejects.toThrow(/permission denied/);
    await expect(db.query('SELECT open_order_refund($1::uuid,$2::uuid)', [id, admin])).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT record_order_refund_state($1::uuid,'re_x','refunded','tr_fixture',2929::bigint,'EUR')", [started.refund_id])).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT fail_order_refund($1::uuid,'x')", [started.refund_id])).rejects.toThrow(/permission denied/);
    await expect(db.query('SELECT begin_order_refund($1::uuid,$2::uuid,$3,$4)', [id, admin, 'full', null])).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT complete_order_refund($1::uuid,'re_x','refunded')", [started.refund_id])).rejects.toThrow(/permission denied/);
    await db.exec('RESET ROLE');
  }
  await db.exec('SET ROLE anon');
  await expect(db.query('SELECT * FROM order_refunds')).rejects.toThrow(/permission denied/);
  await db.exec(`RESET ROLE; SET request.jwt.claim.sub='${stranger}'; SET ROLE authenticated`);
  expect((await db.query('SELECT * FROM order_refunds')).rows).toHaveLength(0);
  await expect(db.query("UPDATE order_refunds SET status='failed'")).rejects.toThrow(/permission denied/);
  await db.exec(`RESET ROLE; SET request.jwt.claim.sub='${admin}'; SET ROLE authenticated`);
  expect((await db.query('SELECT * FROM order_refunds')).rows).toHaveLength(1);
  await db.exec('RESET ROLE; SET ROLE service_role');
  expect((await db.query<{ r: any }>('SELECT open_order_refund($1::uuid,$2::uuid) r', [id, admin])).rows[0].r.state).toBe('requested');
});
