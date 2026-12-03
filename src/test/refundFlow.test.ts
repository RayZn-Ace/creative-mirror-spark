// @vitest-environment node
// The refund function's decisions end to end: synthetic Mollie answers against an isolated PGlite
// database with the repository migrations. No Cloud data, no provider call, no mail.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
import { runRefund } from '../../supabase/functions/refund-order/flow';
import { admin, stranger, createRefundDb, resetRefundDb, withTickets, rpcFor, fakeMollie } from './fixtures/refundHarness';
let db: PGlite, order: string, mollie: ReturnType<typeof fakeMollie>;
beforeAll(async () => { db = await createRefundDb(); }, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => { await resetRefundDb(db); order = await withTickets(db); mollie = fakeMollie(order); });
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const run = (checkOnly: boolean, actor = admin, key = 'fixture') =>
  runRefund({ orderId: order, actorId: actor, checkOnly, ...(checkOnly ? {} : { mode: 'full', reason: null }) }, { rpc: rpcFor(db), key, request: mollie.request });
const refund = () => one<any>('SELECT * FROM order_refunds ORDER BY created_at DESC LIMIT 1');
const ticketStates = async () => (await db.query<{ status: string }>('SELECT status FROM tickets WHERE order_id=$1 ORDER BY qr_code', [order])).rows.map(t => t.status);
const untouched = async () => {
  expect(await ticketStates()).toEqual(['valid', 'checked_in']);
  expect(await one<any>('SELECT status,refund_status,refunded_at,refunded_amount_minor FROM orders WHERE id=$1', [order])).toEqual({ status: 'paid', refund_status: null, refunded_at: null, refunded_amount_minor: null });
};

for (const status of ['queued', 'pending', 'processing']) it(`Mollie accepting the refund as ${status} is reported as not final and changes no ticket`, async () => {
  mollie.state.createStatus = status;
  const reply = await run(false);
  expect(reply).toMatchObject({ ok: false, status: 'pending' });
  expect(reply.amount_minor).toBeUndefined();
  await untouched();
  expect(await refund()).toMatchObject({ status: 'requested', provider_refund_id: 're_fixture1', provider_status: status, completed_at: null });
  // Checking again while nothing changed: still open, read-only.
  expect(await run(true)).toMatchObject({ ok: false, status: 'pending' });
  await untouched();
  expect(mollie.state.posts).toBe(1);
});
it('the check finalises once Mollie reports refunded: tickets blocked, used ticket kept, refund noted', async () => {
  await run(false);
  mollie.state.refunds[0].status = 'processing';
  expect((await run(true)).status).toBe('pending');
  mollie.state.refunds[0].status = 'refunded';
  expect(await run(true)).toEqual({ ok: true, status: 'refunded', amount_minor: 2929, currency: 'EUR', cancelled_tickets: 1 });
  expect(await ticketStates()).toEqual(['cancelled', 'checked_in']);
  const o = await one<any>('SELECT status,refund_status,refunded_at,refunded_amount_minor FROM orders WHERE id=$1', [order]);
  expect(o).toMatchObject({ status: 'paid', refund_status: 'refunded' }); expect(Number(o.refunded_amount_minor)).toBe(2929); expect(o.refunded_at).toBeTruthy();
  expect(await refund()).toMatchObject({ status: 'refunded', provider_status: 'refunded', provider_refund_id: 're_fixture1', provider_payment_id: 'tr_fixture' });
  expect(mollie.state.posts).toBe(1);
  // Checking a finished refund again answers from the record: no payout, no provider call, no change.
  const reads = mollie.state.reads;
  expect(await run(true)).toEqual({ ok: true, status: 'refunded', amount_minor: 2929, currency: 'EUR', cancelled_tickets: 1 });
  expect(mollie.state.reads).toBe(reads); expect(mollie.state.posts).toBe(1);
  expect((await run(false)).status).toBe('rejected'); expect(mollie.state.posts).toBe(1);
});
it('a refund Mollie confirms as refunded straight away is final at once', async () => {
  mollie.state.createStatus = 'refunded';
  expect(await run(false)).toMatchObject({ ok: true, status: 'refunded', cancelled_tickets: 1 });
  expect(await ticketStates()).toEqual(['cancelled', 'checked_in']);
});
for (const status of ['failed', 'canceled']) it(`a refund Mollie later reports as ${status} is shown as refused and keeps every ticket`, async () => {
  await run(false);
  mollie.state.refunds[0].status = status;
  expect(await run(true)).toMatchObject({ ok: false, status: 'rejected' });
  await untouched();
  expect(await refund()).toMatchObject({ status: 'failed', failure_code: `provider_${status}` });
  // The check never pays: only a deliberate new start does.
  expect((await run(true)).status).toBe('rejected');
  expect(mollie.state.posts).toBe(1);
  expect((await run(false)).status).toBe('pending');
  expect(mollie.state.posts).toBe(2);
});
it('an unknown provider status is neither success nor failure', async () => {
  mollie.state.createStatus = 'settled';
  expect(await run(false)).toMatchObject({ ok: false, status: 'uncertain' });
  expect(await run(true)).toMatchObject({ ok: false, status: 'uncertain' });
  await untouched();
  expect(await refund()).toMatchObject({ status: 'requested', provider_status: 'unknown' });
  expect(mollie.state.posts).toBe(1);
});
it('a lost answer is found again by reading, without a second payout', async () => {
  mollie.state.post = 'lost';
  expect((await run(false)).status).toBe('uncertain');
  await untouched();
  expect((await refund()).provider_refund_id).toBeNull();
  mollie.state.post = 'ok';
  expect((await run(true)).status).toBe('pending');
  expect(await refund()).toMatchObject({ status: 'requested', provider_refund_id: 're_fixture1', provider_status: 'queued' });
  expect((await run(false)).status).toBe('rejected'); // pressing "Erstatten" again is refused
  expect(mollie.state.posts).toBe(1); expect(mollie.state.refunds).toHaveLength(1);
});
const age = (interval: string) => db.query(`UPDATE order_refunds SET created_at=now()-interval '${interval}'`);
const stillOpen = async (providerRefundId: string | null) => {
  expect(await refund()).toMatchObject({ status: 'requested', failure_code: null, completed_at: null, provider_refund_id: providerRefundId });
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(1);
  await untouched();
};
it('an unclear payout request Mollie does not list stays open however long ago it was, and never frees a new start', async () => {
  mollie.state.post = 'never';
  expect((await run(false)).status).toBe('uncertain');
  mollie.state.post = 'ok';
  for (const interval of ['1 minute', '16 minutes', '2 days', '400 days']) {
    await age(interval);
    const reply = await run(true);
    expect(reply).toMatchObject({ ok: false, status: 'uncertain' });
    expect(reply.message).toContain('bleibt offen'); expect(reply.message).not.toContain('neu starten');
    await stillOpen(null);
    // A new start is refused by the open attempt before any provider call.
    const reads = mollie.state.reads;
    const again = await run(false);
    expect(again).toMatchObject({ ok: false, status: 'rejected' }); expect(again.message).toContain('läuft bereits');
    expect(mollie.state.reads).toBe(reads);
  }
  expect(mollie.state.posts).toBe(1); expect(mollie.state.refunds).toHaveLength(0);
});
it('a refund that shows up at Mollie only long after the unclear request is adopted, never paid a second time', async () => {
  mollie.state.post = 'lost'; mollie.state.hidden = true; // Mollie created it, the answer was lost, the list is still empty
  expect((await run(false)).status).toBe('uncertain');
  mollie.state.post = 'ok';
  await age('3 days');
  expect((await run(true)).status).toBe('uncertain');
  await stillOpen(null);
  expect((await run(false)).status).toBe('rejected');
  mollie.state.hidden = false; // now it appears, with this record's id
  expect((await run(true)).status).toBe('pending');
  await stillOpen('re_fixture1');
  mollie.state.refunds[0].status = 'refunded';
  expect(await run(true)).toEqual({ ok: true, status: 'refunded', amount_minor: 2929, currency: 'EUR', cancelled_tickets: 1 });
  expect(await ticketStates()).toEqual(['cancelled', 'checked_in']);
  expect(mollie.state.posts).toBe(1); expect(mollie.state.refunds).toHaveLength(1);
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(1);
});
it('a 404 for a refund Mollie had already accepted keeps the attempt open and blocked', async () => {
  expect((await run(false)).status).toBe('pending');
  mollie.state.hidden = true;
  await age('30 days');
  expect(await run(true)).toMatchObject({ ok: false, status: 'uncertain' });
  await stillOpen('re_fixture1');
  expect((await refund()).provider_status).toBe('queued');
  expect((await run(false)).status).toBe('rejected');
  expect(mollie.state.posts).toBe(1);
});
it('two starts at the same moment send one payout request; the second is refused, also after the first stayed unclear', async () => {
  mollie.state.post = 'never';
  const replies = await Promise.all([run(false), run(false)]);
  expect(replies.map(r => r.status).sort()).toEqual(['rejected', 'uncertain']);
  expect(mollie.state.posts).toBe(1);
  mollie.state.post = 'ok';
  await age('2 days');
  const later = await Promise.all([run(false), run(true), run(false)]);
  expect(later.map(r => r.status)).toEqual(['rejected', 'uncertain', 'rejected']);
  expect(mollie.state.posts).toBe(1);
  await stillOpen(null);
});
it('an unreachable or keyless provider during a check changes nothing', async () => {
  await run(false);
  mollie.state.refunds[0].status = 'refunded';
  mollie.state.offline = true;
  expect((await run(true)).status).toBe('uncertain');
  mollie.state.offline = false;
  expect((await run(true, admin, '')).status).toBe('uncertain'); // no provider key configured
  await untouched();
  expect((await refund()).status).toBe('requested');
});
for (const [name, change] of [
  ['another amount', { amount: { value: '1.00', currency: 'EUR' } }],
  ['another currency', { amount: { value: '29.29', currency: 'CHF' } }],
  ['another payment', { paymentId: 'tr_other' }],
  ['another order', { metadata: { order_id: 'other', refund_id: 'x' } }],
  ['another refund id', { id: 're_other' }],
] as const) it(`a refunded answer for ${name} is not accepted`, async () => {
  await run(false);
  Object.assign(mollie.state.refunds[0], change, { status: 'refunded' });
  if (name === 'another order') mollie.state.refunds[0].metadata.refund_id = (await refund()).id;
  const reply = await run(true);
  expect(reply.ok).toBe(false); expect(reply.status).toBe('uncertain');
  await untouched();
  expect(await refund()).toMatchObject({ status: 'requested', provider_status: 'queued' });
  expect(mollie.state.posts).toBe(1);
});
it('a refusal by Mollie pays nothing, blocks nothing and can be started again', async () => {
  mollie.state.post = 'refuse';
  expect(await run(false)).toMatchObject({ ok: false, status: 'rejected' });
  await untouched();
  expect(await refund()).toMatchObject({ status: 'failed', failure_code: 'mollie_422', provider_refund_id: null });
  mollie.state.payment.amountRemaining = { value: '5.00', currency: 'EUR' };
  expect((await run(false)).message).toContain('nicht mehr genug');
  expect(mollie.state.posts).toBe(1);
});
it('people without the admin role get nothing started and nothing checked', async () => {
  expect(await run(false, stranger)).toMatchObject({ ok: false, status: 'rejected' });
  expect(await refund()).toBeUndefined();
  await run(false);
  mollie.state.refunds[0].status = 'refunded';
  const reads = mollie.state.reads;
  expect(await run(true, stranger)).toMatchObject({ ok: false, status: 'rejected' });
  // A withdrawn role takes effect on the next call.
  await db.exec('TRUNCATE user_roles');
  expect(await run(true)).toMatchObject({ ok: false, status: 'rejected' });
  expect(mollie.state.reads).toBe(reads);
  await untouched();
});
it('checking an order without an open refund starts nothing', async () => {
  expect(await run(true)).toMatchObject({ ok: false, status: 'rejected' });
  expect(await refund()).toBeUndefined();
  expect(mollie.state.posts).toBe(0); expect(mollie.state.reads).toBe(0);
});
it('overlapping checks and a repeated final answer block the ticket once', async () => {
  await run(false);
  mollie.state.refunds[0].status = 'refunded';
  const replies = await Promise.all([run(true), run(true), run(true)]);
  for (const reply of replies) expect(reply).toEqual({ ok: true, status: 'refunded', amount_minor: 2929, currency: 'EUR', cancelled_tickets: 1 });
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(1);
  expect((await refund()).cancelled_ticket_ids).toHaveLength(1);
  expect(mollie.state.posts).toBe(1);
});
