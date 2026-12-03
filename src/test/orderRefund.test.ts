// @vitest-environment node
// Isolated PGlite database: no managed Cloud data, no provider call, no mail.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
const event = '11111111-1111-4111-8111-111111111111', cat = '22222222-2222-4222-8222-222222222222';
const admin = '66666666-6666-4666-8666-666666666666', stranger = '55555555-5555-4555-8555-555555555555';
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(new URL('./fixtures/security.sql', import.meta.url), 'utf8'));
  await db.exec(`CREATE SCHEMA cron; CREATE TABLE cron.fixture_job(id bigint primary key,active boolean); INSERT INTO cron.fixture_job VALUES(1,false);
    CREATE FUNCTION cron.alter_job(job_id bigint,active boolean) RETURNS void LANGUAGE sql AS $$ UPDATE cron.fixture_job SET active=$2 WHERE id=$1 $$;`);
  const dir = new URL('../../drizzle/migrations/', import.meta.url);
  const names = readdirSync(dir).filter(name => /^\d{4}_.*\.sql$/.test(name)).sort();
  for (const name of names.filter(name => name >= '0002' && name < '0014')) await db.exec(readFileSync(new URL(name, dir), 'utf8'));
  const refund = names.find(name => /^\d{4}_admin_order_refunds\.sql$/.test(name));
  await db.exec(readFileSync(process.env.ORDER_REFUND_SQL ?? new URL(refund!, dir), 'utf8'));
  // Reproduce inherited hosted default grants before applying explicit least privilege.
  await db.exec('GRANT ALL ON order_refunds TO anon,authenticated');
  await db.exec(readFileSync(new URL(names.find(name => /^\d{4}_private_order_refund_grants\.sql$/.test(name))!, dir), 'utf8'));
}, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec('RESET ROLE; RESET request.jwt.claim.sub; TRUNCATE order_refunds,events,ticket_categories,orders,tickets,coupons,user_roles');
  await db.query("INSERT INTO events(id,title,date,status,is_16plus) VALUES($1,'Fixture',CURRENT_DATE+7,'published',true)", [event]);
  await db.query("INSERT INTO ticket_categories(id,event_id,name,price,group_size,max_capacity) VALUES($1,$2,'Fixture',12.90,1,2)", [cat, event]);
  await db.query("INSERT INTO user_roles(user_id,role) VALUES($1,'admin')", [admin]);
});
// 2 tickets à 12,90 + 2,49 Gebühr + 1,00 Ticketschutz = 29,29
async function paidOrder(extra = "'paid','mollie','tr_fixture'") {
  const id = (await db.query<{ id: string }>(`INSERT INTO orders(email,name,event_id,items,total_amount,service_fee,insurance_fee,currency,provider_amount_minor,status,payment_provider,mollie_payment_id,paid_at)
    VALUES('fixture@example.invalid','Fixture',$1,$2,29.29,2.49,1.00,'EUR',2929,${extra},now()) RETURNING id`, [event, JSON.stringify([{ ticketId: cat, quantity: 2, group_size: 1 }])])).rows[0].id;
  return id;
}
async function withTickets() {
  const id = await paidOrder();
  await db.query("INSERT INTO tickets(order_id,event_id,ticket_category_id,holder_email,qr_code,status) VALUES($1,$2,$3,'fixture@example.invalid','QR1','valid'),($1,$2,$3,'fixture@example.invalid','QR2','checked_in')", [id, event, cat]);
  return id;
}
const begin = async (order: string, mode = 'full', actor = admin) => (await db.query<{ r: any }>('SELECT begin_order_refund($1::uuid,$2::uuid,$3,$4) r', [order, actor, mode, 'Fixture'])).rows[0].r;
const complete = async (refund: string) => (await db.query<{ r: any }>("SELECT complete_order_refund($1::uuid,'re_fixture','queued') r", [refund])).rows[0].r;
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];

it('full refund returns exactly the amount the provider charged', async () => {
  expect((await begin(await withTickets())).amount_minor).toBe(2929);
});
it('refund without fees keeps service fee and ticket protection', async () => {
  expect((await begin(await withTickets(), 'without_fees')).amount_minor).toBe(2929 - 249 - 100);
});
it('only admins can start a refund', async () => {
  const id = await withTickets();
  await expect(begin(id, 'full', stranger)).rejects.toThrow(/Berechtigung/);
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(0);
});
it('unpaid, non-Mollie and unknown orders cannot be refunded', async () => {
  await db.exec('UPDATE ticket_categories SET max_capacity=50');
  await expect(begin(await paidOrder("'pending','mollie','tr_fixture'"))).rejects.toThrow(/bezahlte/);
  await expect(begin(await paidOrder("'paid','stripe',NULL"))).rejects.toThrow(/Mollie/);
  await expect(begin(await paidOrder("'paid',NULL,NULL"))).rejects.toThrow(/Mollie/);
  await expect(begin('99999999-9999-4999-8999-999999999999')).rejects.toThrow(/nicht gefunden/);
  await expect(begin(await withTickets(), 'half')).rejects.toThrow(/Erstattungsart/);
});
it('completed refund blocks valid tickets, keeps the entry record and notes the refund on the paid order', async () => {
  const id = await withTickets();
  const started = await begin(id);
  const done = await complete(started.refund_id);
  expect(done.cancelled_tickets).toBe(1);
  const tickets = (await db.query<{ qr_code: string; status: string }>('SELECT qr_code,status FROM tickets WHERE order_id=$1 ORDER BY qr_code', [id])).rows;
  expect(tickets).toEqual([{ qr_code: 'QR1', status: 'cancelled' }, { qr_code: 'QR2', status: 'checked_in' }]);
  const order = await one<any>('SELECT status,refund_status,refunded_amount_minor,refunded_at,total_amount,provider_amount_minor FROM orders WHERE id=$1', [id]);
  expect(order.status).toBe('paid');
  expect(order.refund_status).toBe('refunded');
  expect(Number(order.refunded_amount_minor)).toBe(2929);
  expect(order.refunded_at).toBeTruthy();
  expect(Number(order.total_amount)).toBe(29.29);
  expect(Number(order.provider_amount_minor)).toBe(2929);
  const row = await one<any>('SELECT status,provider_refund_id,requested_by,cancelled_ticket_ids FROM order_refunds WHERE id=$1', [started.refund_id]);
  expect(row.status).toBe('refunded'); expect(row.provider_refund_id).toBe('re_fixture'); expect(row.requested_by).toBe(admin); expect(row.cancelled_ticket_ids).toHaveLength(1);
});
it('the blocked seat goes back on sale', async () => {
  const id = await withTickets();
  const before = await one<{ available: string }>('SELECT available FROM reservation_inventory($1) WHERE ticket_category_id=$2', [event, cat]);
  await complete((await begin(id)).refund_id);
  const after = await one<{ available: string }>('SELECT available FROM reservation_inventory($1) WHERE ticket_category_id=$2', [event, cat]);
  expect(Number(before.available)).toBe(0); expect(Number(after.available)).toBe(1);
});
it('an order can be refunded only once and completing twice changes nothing', async () => {
  const id = await withTickets();
  const started = await begin(id);
  await complete(started.refund_id);
  expect((await complete(started.refund_id)).already_completed).toBe(true);
  await expect(begin(id)).rejects.toThrow(/bereits erstattet/);
  await expect(db.query("INSERT INTO order_refunds(order_id,provider_payment_id,amount_minor,currency,mode,requested_by) VALUES($1,'tr_fixture',1,'EUR','full',$2)", [id, admin])).rejects.toThrow();
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM order_refunds')).n)).toBe(1);
});
it('an unclear attempt is resumed with the same refund id instead of a second payout', async () => {
  const id = await withTickets();
  const first = await begin(id, 'without_fees');
  const again = await begin(id, 'full');
  expect(again.refund_id).toBe(first.refund_id); expect(again.resumed).toBe(true); expect(again.amount_minor).toBe(first.amount_minor);
});
it('a refund the provider refused leaves tickets valid and can be tried again', async () => {
  const id = await withTickets();
  const first = await begin(id);
  expect((await one<{ r: boolean }>("SELECT fail_order_refund($1::uuid,'mollie_422') r", [first.refund_id])).r).toBe(true);
  expect((await one<{ status: string }>("SELECT status FROM tickets WHERE qr_code='QR1'")).status).toBe('valid');
  expect((await one<{ refund_status: string | null }>('SELECT refund_status FROM orders WHERE id=$1', [id])).refund_status).toBeNull();
  await expect(complete(first.refund_id)).rejects.toThrow(/abgeschlossen/);
  expect((await begin(id)).refund_id).not.toBe(first.refund_id);
});
it('a provider webhook replay after the refund does not issue new tickets', async () => {
  const id = await withTickets();
  await complete((await begin(id)).refund_id);
  await db.query("SELECT finalize_ticket_payment($1::uuid,'mollie','tr_fixture','EUR',2929::bigint,'paid',now())", [id]);
  expect(Number((await one<{ n: number }>("SELECT count(*) n FROM tickets WHERE order_id=$1 AND status='valid'", [id])).n)).toBe(0);
  expect(Number((await one<{ n: number }>('SELECT count(*) n FROM tickets WHERE order_id=$1', [id])).n)).toBe(2);
});
it('visitors and signed-in non-admins can neither run refunds nor read them', async () => {
  const id = await withTickets();
  const started = await begin(id);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`);
    await expect(db.query('SELECT begin_order_refund($1::uuid,$2::uuid,$3,$4)', [id, admin, 'full', null])).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT complete_order_refund($1::uuid,'re_x','refunded')", [started.refund_id])).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT fail_order_refund($1::uuid,'x')", [started.refund_id])).rejects.toThrow(/permission denied/);
    await db.exec('RESET ROLE');
  }
  await db.exec('SET ROLE anon');
  await expect(db.query('SELECT * FROM order_refunds')).rejects.toThrow(/permission denied/);
  await db.exec(`RESET ROLE; SET request.jwt.claim.sub='${stranger}'; SET ROLE authenticated`);
  expect((await db.query('SELECT * FROM order_refunds')).rows).toHaveLength(0);
  await expect(db.query("UPDATE order_refunds SET status='failed'")).rejects.toThrow(/permission denied/);
  await db.exec(`RESET ROLE; SET request.jwt.claim.sub='${admin}'; SET ROLE authenticated`);
  expect((await db.query('SELECT * FROM order_refunds')).rows).toHaveLength(1);
});
