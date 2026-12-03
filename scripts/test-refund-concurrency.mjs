#!/usr/bin/env node
// Isolated local PostgreSQL only (temporary Unix socket): no Cloud connection, provider, mail or scanner.
// Real parallel sessions against the full repository migration chain plus the pending refund change.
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
  // The whole chain, verbatim from the repository: the pre-Drizzle baseline (supabase/migrations), then
  // drizzle/migrations 0000-0016 in journal order, then the pending candidate. No project schema fixture.
  await control.unsafe(`ALTER DATABASE postgres SET search_path = "$user", public, extensions`);
  await Promise.all([a.end(), b.end(), control.end()]);
  control = postgres(options); a = postgres(options); b = postgres(options);
  await control.unsafe(read('./fixtures/hosted-platform.sql'));
  const files = dir => readdirSync(new URL(dir, import.meta.url)).filter(n => n.endsWith('.sql')).sort();
  // Accounts that already existed when a baseline file granted them a role (ids as written in that file).
  const baseline = files('../supabase/migrations/');
  for (const name of baseline) for (const [, id] of read(`../supabase/migrations/${name}`).matchAll(/INSERT INTO public\.user_roles \(user_id, role\) VALUES \('([0-9a-f-]{36})'/g))
    await control`INSERT INTO auth.users(id, email) VALUES (${id}, 'fixture-account@example.invalid') ON CONFLICT DO NOTHING`;
  // The baseline was not written to be replayed on an empty database: a file that fails is skipped whole and named.
  const skipped = [];
  for (const name of baseline) try { await control.unsafe(read(`../supabase/migrations/${name}`)); } catch (e) { skipped.push(`${name}: ${e.message}`); }
  assert.ok(skipped.every(line => /already exists/.test(line)), `baseline file failed for another reason:\n${skipped.join('\n')}`);
  const journal = JSON.parse(read('../drizzle/migrations/meta/_journal.json')).entries.map(e => e.tag);
  assert.deepEqual(files('../drizzle/migrations/').map(n => n.replace(/\.sql$/, '')), journal);
  assert.equal(journal.length, 17); assert.match(journal[16], /^0016_/);
  // Strict from here on: any error in 0000-0016 or the candidate ends the run.
  for (const tag of journal) await control.unsafe(read(`../drizzle/migrations/${tag}.sql`));
  await control.unsafe(read('../drizzle/pending/refund_final_provider_state.sql'));
  console.log(`Applied on PostgreSQL ${(await control`SHOW server_version`)[0].server_version}: ${baseline.length - skipped.length}/${baseline.length} baseline files, drizzle ${journal[0].slice(0, 4)}-${journal[16].slice(0, 4)} (${journal.length} files, all), pending/refund_final_provider_state.sql`);
  for (const line of skipped) console.log(`Baseline file skipped: ${line}`);
  const event = '11111111-1111-4111-8111-111111111111', cat = '22222222-2222-4222-8222-222222222222', admin = '66666666-6666-4666-8666-666666666666';
  let order;
  const setup = async () => {
    await control.unsafe('TRUNCATE order_refunds,events,ticket_categories,orders,tickets,user_roles CASCADE');
    await control`INSERT INTO auth.users(id, email) VALUES (${admin}, 'fixture-admin@example.invalid') ON CONFLICT DO NOTHING`;
    await control`INSERT INTO events(id,title,slug,date,status,is_16plus) VALUES(${event},'Fixture','fixture',CURRENT_DATE+7,'published',true)`;
    await control`INSERT INTO ticket_categories(id,event_id,name,price,max_capacity,group_size) VALUES(${cat},${event},'Fixture',12.90,2,1)`;
    await control`INSERT INTO user_roles(user_id,role) VALUES(${admin},'admin') ON CONFLICT DO NOTHING`;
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
  const race = values(await overlap(tx => record(tx, second, 'refunded'), tx => tx`SELECT fail_order_refund(${second},'mollie_422') r`));
  assert.equal(race[0].state, 'refunded'); assert.equal(race[1], false);
  assert.equal((await control`SELECT status FROM order_refunds`)[0].status, 'refunded');
  console.log('PASS: final confirmation vs. a refusal arriving at the same moment: the confirmed refund wins, nothing is released for a second payout');

  // Unclear payout request, long ago, nothing known at Mollie: stays open and keeps every new start out.
  await setup();
  const stale = (await start(control))[0].r.refund_id;
  await control`UPDATE order_refunds SET created_at = now() - interval '400 days' WHERE id = ${stale}`;
  for (const code of ['not_created', 'timeout', 'not_found', null]) assert.equal((await control`SELECT fail_order_refund(${stale},${code}) r`)[0].r, false);
  const blocked = await overlap(start, start);
  assert.deepEqual(blocked.map(r => r.status), ['rejected', 'rejected']);
  for (const r of blocked) assert.match(r.reason.message, /läuft bereits/);
  const open = (await control`SELECT status,failure_code,completed_at,provider_refund_id FROM order_refunds`);
  assert.deepEqual([...open].map(r => ({ ...r })), [{ status: 'requested', failure_code: null, completed_at: null, provider_refund_id: null }]);
  assert.deepEqual(await tickets(), ['valid', 'checked_in']);
  console.log('PASS: open attempt 400 days old without provider id: cannot be closed for time/timeout/not-found; two parallel new starts are both refused; one record, tickets untouched');

  // The matching refund shows up late, while another admin presses "Erstatten" at the same moment.
  const late = await overlap(tx => record(tx, stale, 'refunded'), start);
  assert.equal(late[0].status, 'fulfilled'); assert.equal(late[0].value[0].r.state, 'refunded');
  assert.equal(late[1].status, 'rejected'); assert.match(late[1].reason.message, /bereits erstattet/);
  assert.equal(await count(), 1); assert.deepEqual(await tickets(), ['cancelled', 'checked_in']);
  console.log('PASS: late matching refund is adopted by the old attempt while a parallel new start is refused: one record, one payout reference');

  // SQL NULL must never pass the integrity rule as a confirmed refund.
  await setup();
  const forged = (await start(control))[0].r.refund_id;
  const refused = async query => { await assert.rejects(query, e => e.code === '23514' && e.constraint_name === 'order_refunds_final_needs_provider_refunded'); };
  await refused(control`UPDATE order_refunds SET status='refunded', provider_refund_id='re_forged', completed_at=now() WHERE id=${forged}`);
  await refused(control`UPDATE order_refunds SET status='refunded', provider_status=NULL, provider_refund_id='re_forged', completed_at=now() WHERE id=${forged}`);
  await refused(control`UPDATE order_refunds SET status='refunded', provider_status='refunded', provider_refund_id=NULL, completed_at=now() WHERE id=${forged}`);
  await refused(control`UPDATE order_refunds SET status='refunded', provider_status='refunded', provider_refund_id='re_forged', completed_at=NULL WHERE id=${forged}`);
  await assert.rejects(control`UPDATE orders SET refund_status='refunded', refunded_at=now(), refunded_amount_minor=2929 WHERE id=${order}`, /bestätigter Erstattung/);
  assert.equal((await control`SELECT status FROM order_refunds`)[0].status, 'requested');
  assert.deepEqual(await tickets(), ['valid', 'checked_in']);
  console.log('PASS: database lock: status refunded with provider status NULL, missing provider id or missing timestamp is refused (23514); no order note without a confirmed record');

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
