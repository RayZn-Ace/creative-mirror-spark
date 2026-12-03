#!/usr/bin/env node
// Isolated local PostgreSQL only (temporary Unix socket): no Cloud connection, provider, mail or scanner.
// Real parallel sessions against exactly the repository migrations plus the pending refund change.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import postgres from 'postgres';
const dir = mkdtempSync(join(tmpdir(), 'nightlife-refund-'));
const root = process.getuid?.() === 0;
const user = root ? 'lovable' : userInfo().username;
const env = { PATH: process.env.PATH, HOME: dir, LC_ALL: 'C' };
const command = (name, args) => execFileSync(root ? 'setpriv' : name, root ? ['--reuid=1000', '--regid=1000', '--clear-groups', name, ...args] : args, { env, stdio: 'pipe' });
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
let a, b, control, started = false;
try {
  if (root) execFileSync('chown', ['1000:1000', dir]);
  command('initdb', ['-D', join(dir, 'data'), '-A', 'trust', '--no-locale']);
  command('pg_ctl', ['-D', join(dir, 'data'), '-l', join(dir, 'server.log'), '-o', `-h '' -k ${dir} -p 55440`, '-w', 'start']); started = true;
  const options = { host: dir, port: 55440, username: user, database: 'postgres', max: 1, connect_timeout: 5, onnotice: () => {} };
  control = postgres(options); a = postgres(options); b = postgres(options);
  await control.unsafe(read('../src/test/fixtures/security.sql'));
  await control.unsafe(`CREATE SCHEMA cron; CREATE TABLE cron.fixture_job(id bigint primary key,active boolean); INSERT INTO cron.fixture_job VALUES(1,false); CREATE FUNCTION cron.alter_job(job_id bigint,active boolean) RETURNS void LANGUAGE sql AS $$ UPDATE cron.fixture_job SET active=$2 WHERE id=$1 $$;`);
  const applied = [];
  for (const name of readdirSync(new URL('../drizzle/migrations/', import.meta.url)).filter(n => /^\d{4}_.*\.sql$/.test(n)).sort().filter(n => n >= '0002' && n < '0016')) {
    if (/private_reservation_job_grants/.test(name)) await control.unsafe('GRANT ALL ON reservation_job_control TO anon,authenticated');
    if (/private_order_refund_grants/.test(name)) await control.unsafe('GRANT ALL ON order_refunds TO anon,authenticated');
    await control.unsafe(read(`../drizzle/migrations/${name}`)); applied.push(name.slice(0, 4));
  }
  await control.unsafe(read('../drizzle/pending/refund_final_provider_state.sql'));
  console.log(`Migrations applied: ${applied.join(' ')} + pending/refund_final_provider_state.sql on ${(await control`SHOW server_version`)[0].server_version}`);
  const event = '11111111-1111-4111-8111-111111111111', cat = '22222222-2222-4222-8222-222222222222', admin = '66666666-6666-4666-8666-666666666666';
  let order;
  const setup = async () => {
    await control.unsafe('TRUNCATE order_refunds,events,ticket_categories,orders,tickets,user_roles');
    await control`INSERT INTO events(id,title,date,status,is_16plus) VALUES(${event},'Fixture',CURRENT_DATE+7,'published',true)`;
    await control`INSERT INTO ticket_categories(id,event_id,name,price,max_capacity,group_size) VALUES(${cat},${event},'Fixture',12.90,2,1)`;
    await control`INSERT INTO user_roles(user_id,role) VALUES(${admin},'admin')`;
    order = (await control`INSERT INTO orders(email,name,event_id,items,total_amount,service_fee,insurance_fee,currency,provider_amount_minor,status,payment_provider,mollie_payment_id,paid_at)
      VALUES('fixture@example.invalid','Fixture',${event},${control.json([{ ticketId: cat, quantity: 2, group_size: 1 }])},29.29,2.49,1.00,'EUR',2929,'paid','mollie','tr_fixture',now()) RETURNING id`)[0].id;
    await control`INSERT INTO tickets(order_id,event_id,ticket_category_id,holder_email,qr_code,status) VALUES(${order},${event},${cat},'fixture@example.invalid','QR1','valid'),(${order},${event},${cat},'fixture@example.invalid','QR2','checked_in')`;
  };
  const start = sql => sql`SELECT start_order_refund(${order},${admin},'full',NULL) r`;
  const record = (sql, refund, status) => sql`SELECT record_order_refund_state(${refund},'re_fixture',${status},'tr_fixture',2929::bigint,'EUR') r`;
  // Session a does its work and keeps the transaction (and row locks) open; only then session b starts,
  // so b really waits on a's locks and the order of the two is fixed.
  const overlap = (first, second) => {
    let reached; const held = new Promise(resolve => { reached = resolve; });
    const one = a.begin(async tx => { try { return await first(tx); } finally { reached(); await tx`SELECT pg_sleep(0.2)`; } });
    return Promise.allSettled([one, held.then(() => b.begin(tx => second(tx)))]);
  };
  const values = settled => settled.map(r => { assert.equal(r.status, 'fulfilled'); return r.value[0].r; });
  const tickets = async () => (await control`SELECT status FROM tickets ORDER BY qr_code`).map(t => t.status);
  const count = async () => Number((await control`SELECT count(*) n FROM order_refunds`)[0].n);

  await setup();
  const starts = await overlap(start, start);
  assert.equal(starts.filter(r => r.status === 'fulfilled').length, 1);
  assert.match(starts.find(r => r.status === 'rejected').reason.message, /läuft bereits/);
  assert.equal(await count(), 1);
  console.log('PASS: two admins start a refund at the same moment: one refund record, the other is refused before any payout');

  const refund = (await control`SELECT id FROM order_refunds`)[0].id;
  const interim = values(await overlap(tx => record(tx, refund, 'queued'), tx => record(tx, refund, 'pending')));
  assert.deepEqual(interim.map(r => r.state), ['pending', 'pending']);
  assert.deepEqual(await tickets(), ['valid', 'checked_in']);
  assert.equal((await control`SELECT refund_status FROM orders`)[0].refund_status, null);
  console.log('PASS: parallel interim answers (queued/pending): tickets stay valid, no refund note');

  const finals = values(await overlap(tx => record(tx, refund, 'refunded'), tx => record(tx, refund, 'refunded')));
  assert.deepEqual(finals.map(r => r.already_completed), [false, true]);
  assert.deepEqual(finals.map(r => r.cancelled_tickets), [1, 1]);
  assert.deepEqual(await tickets(), ['cancelled', 'checked_in']);
  const done = (await control`SELECT r.status,r.provider_status,cardinality(r.cancelled_ticket_ids) n,r.completed_at=o.refunded_at same,o.refund_status,o.refunded_amount_minor FROM order_refunds r JOIN orders o ON o.id=r.order_id`)[0];
  assert.deepEqual({ ...done, refunded_amount_minor: Number(done.refunded_amount_minor) }, { status: 'refunded', provider_status: 'refunded', n: 1, same: true, refund_status: 'refunded', refunded_amount_minor: 2929 });
  console.log('PASS: two simultaneous final confirmations: valid ticket blocked once, used ticket kept, one timestamped note');

  await setup();
  const second = (await start(control))[0].r.refund_id;
  const race = values(await overlap(tx => record(tx, second, 'refunded'), tx => tx`SELECT fail_order_refund(${second},'not_created') r`));
  assert.equal(race[0].state, 'refunded'); assert.equal(race[1], false);
  assert.equal((await control`SELECT status FROM order_refunds`)[0].status, 'refunded');
  console.log('PASS: final confirmation vs. closing as "not created": the confirmed refund wins, nothing is released for a second payout');

  await setup();
  const third = (await start(control))[0].r.refund_id;
  const clash = await overlap(tx => record(tx, third, 'failed'), tx => record(tx, third, 'refunded'));
  assert.equal(clash[0].status, 'fulfilled'); assert.equal(clash[1].status, 'rejected');
  assert.deepEqual(await tickets(), ['valid', 'checked_in']);
  assert.equal((await control`SELECT refund_status FROM orders`)[0].refund_status, null);
  const restart = await overlap(start, start);
  assert.equal(restart.filter(r => r.status === 'fulfilled').length, 1); assert.equal(await count(), 2);
  console.log('PASS: terminal failure first: a late contradicting answer cannot finalise; restart race yields exactly one new attempt');
} finally {
  await Promise.all([a?.end(), b?.end(), control?.end()]);
  if (started) command('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', '-w', 'stop']);
  rmSync(dir, { recursive: true, force: true });
}
