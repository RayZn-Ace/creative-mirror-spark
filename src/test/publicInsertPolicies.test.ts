// @vitest-environment node
// Isolated PGlite regression for the bounded public INSERT rules (never touches the Cloud database).
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const dir = new URL('../../drizzle/migrations/', import.meta.url);
const migration = () => {
  if (process.env.PUBLIC_INSERT_POLICIES_SQL) return readFileSync(process.env.PUBLIC_INSERT_POLICIES_SQL, 'utf8');
  const file = readdirSync(dir).find((f) => f.endsWith('_bounded_public_insert_policies.sql'));
  if (!file) throw new Error('bounded public insert migration not found');
  return readFileSync(new URL(file, dir), 'utf8');
};
// Live keeps the bounded U18 rule as RESTRICTIVE (it only narrows); this later migration adds the rule that allows the insert.
const u18InsertPath = () => {
  const file = readdirSync(dir).find((f) => f.endsWith('_u18_forms_public_insert_path.sql'));
  if (!file) throw new Error('u18 public insert path migration not found');
  return readFileSync(new URL(file, dir), 'utf8');
};
const admin = '66666666-6666-4666-8666-666666666666';
const ticket = '77777777-7777-4777-8777-777777777777';
const tables = ['support_tickets', 'support_messages', 'lounge_bookings', 'muttizettel_submissions', 'page_visits', 'tracking_event_logs', 'u18_forms', 'waitlist'];
let db: PGlite;

const fixture = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE TYPE public.support_category AS ENUM ('refund','support','job','collaboration','location','influencer','other');
CREATE TYPE public.support_priority AS ENUM ('low','normal','high','urgent');
CREATE TYPE public.support_status AS ENUM ('open','in_progress','waiting','resolved','closed');
CREATE TABLE public.admins(user_id uuid PRIMARY KEY);
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()) $$;
CREATE TABLE public.support_tickets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category public.support_category NOT NULL DEFAULT 'support', status public.support_status NOT NULL DEFAULT 'open', priority public.support_priority NOT NULL DEFAULT 'normal', subject text NOT NULL, customer_name text, customer_email text NOT NULL, order_id uuid, event_id uuid, assigned_to uuid, source text DEFAULT 'form', metadata jsonb DEFAULT '{}', resolved_at timestamptz);
CREATE TABLE public.support_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL, sender_type text NOT NULL DEFAULT 'customer', sender_name text, sender_email text, content text NOT NULL, attachments jsonb DEFAULT '[]', is_internal boolean DEFAULT false);
CREATE TABLE public.lounge_bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lounge_id uuid NOT NULL, event_id uuid NOT NULL, customer_name text NOT NULL, customer_email text NOT NULL, customer_phone text, party_size integer DEFAULT 1, message text, status text NOT NULL DEFAULT 'pending', admin_notes text);
CREATE TABLE public.muttizettel_submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, event_name text, parent_name text NOT NULL, parent_address text, parent_zip text, parent_city text, parent_country text DEFAULT 'Deutschland', parent_phone text NOT NULL, parent_birthdate date, parent_email text, child_name text NOT NULL, child_birthdate date NOT NULL, child_address text, child_zip text, child_city text, child_phone text, companion_name text, companion_phone text, companion_birthdate date, status text NOT NULL DEFAULT 'pending', notes text);
CREATE TABLE public.page_visits(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id text NOT NULL, page_url text, referrer text, referrer_source text, user_agent text, left_at timestamptz);
CREATE TABLE public.tracking_event_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pixel_id uuid, provider text NOT NULL, event_name text NOT NULL, event_data jsonb DEFAULT '{}', page_url text, test_mode boolean NOT NULL DEFAULT false);
CREATE TABLE public.u18_forms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parent_name text NOT NULL, minor_name text NOT NULL, parent_address text NOT NULL, minor_address text NOT NULL, parent_phone text NOT NULL, minor_phone text NOT NULL, email text NOT NULL);
CREATE TABLE public.waitlist(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL, email text NOT NULL);
${tables.map((t) => `GRANT ALL ON public.${t} TO anon, authenticated; ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;`).join('\n')}
CREATE POLICY "Anyone can create support tickets" ON public.support_tickets FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Missing ticket requests require validated server path" ON public.support_tickets FOR INSERT TO anon, authenticated WITH CHECK (source IS DISTINCT FROM 'ticket-not-received-form' AND (metadata ->> 'request_type') IS DISTINCT FROM 'ticket_not_received');
CREATE POLICY "Admins can manage support tickets" ON public.support_tickets FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Anyone can insert support messages" ON public.support_messages FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Admins can manage support messages" ON public.support_messages FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Anyone can create lounge bookings" ON public.lounge_bookings FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can insert muttizettel submissions" ON public.muttizettel_submissions FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can insert page visits" ON public.page_visits FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can insert event logs" ON public.tracking_event_logs FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can submit u18 form" ON public.u18_forms FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Bounded U18 public submissions" ON public.u18_forms AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (length(trim(parent_name)) BETWEEN 1 AND 100 AND length(trim(minor_name)) BETWEEN 1 AND 100 AND length(parent_address) BETWEEN 1 AND 500 AND length(minor_address) BETWEEN 1 AND 500 AND length(parent_phone) BETWEEN 1 AND 100 AND length(minor_phone) BETWEEN 1 AND 100 AND length(email) <= 255);
CREATE POLICY "Anyone can insert waitlist" ON public.waitlist FOR INSERT TO public WITH CHECK (true);
`;

const insert = (table: string, row: Record<string, unknown>) => {
  const keys = Object.keys(row);
  return db.query(
    `INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map((_, i) => `$${i + 1}`).join(',')})`,
    keys.map((k) => (row[k] !== null && typeof row[k] === 'object' ? JSON.stringify(row[k]) : row[k])),
  );
};
const denied = (table: string, row: Record<string, unknown>) => expect(insert(table, row)).rejects.toThrow(/row-level security/);
const id = '11111111-1111-4111-8111-111111111111';
const chat = { subject: 'Live-Chat Anfrage', customer_email: 'chat@visitor.local', category: 'support', source: 'chat', metadata: { language: 'de' } };
const job = { subject: 'Bewerbung – Synthetic, Bar', customer_email: 'synthetic@example.invalid', customer_name: 'Synthetic', category: 'job', source: 'jobs-form', metadata: { kommentar: 'x'.repeat(3000) } };
const message = { ticket_id: ticket, sender_type: 'customer', content: 'Hallo', attachments: [{ original: 'Hi', language: 'en' }] };
const booking = { lounge_id: id, event_id: id, customer_name: 'Synthetic', customer_email: 'synthetic@example.invalid', customer_phone: '0123', party_size: 6, message: null };
const mutti = { parent_name: 'Parent', parent_phone: '0123', child_name: 'Child', child_birthdate: '2010-01-01' };
const visit = { session_id: id, page_url: 'https://example.invalid/x?utm_source=' + 'a'.repeat(1200), referrer: null, referrer_source: 'Direkt', user_agent: 'Mozilla/5.0 synthetic' };
const track = { pixel_id: id, provider: 'meta_pixel', event_name: 'Purchase', event_data: { value: 14.74, currency: 'EUR', items: [{ id, quantity: 2 }] }, page_url: 'https://example.invalid/', test_mode: false };
const u18 = { parent_name: 'Parent', minor_name: 'Minor', parent_address: 'Test 1', minor_address: 'Test 1', parent_phone: '0123', minor_phone: '0123', email: 'synthetic@example.invalid' };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(fixture);
  await db.exec(migration());
  if (!process.env.U18_WITHOUT_INSERT_PATH) await db.exec(u18InsertPath());
  await db.query('INSERT INTO admins VALUES($1)', [admin]);
}, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => { await db.exec(`RESET ROLE; RESET request.jwt.claim.sub; TRUNCATE ${tables.join(',')}; SET ROLE anon;`); });

describe('bounded public insert rules', () => {
  it('leaves no unconditional insert rule on the eight tables', async () => {
    await db.exec('RESET ROLE');
    const r = await db.query<{ n: number }>("SELECT count(*)::int n FROM pg_policies WHERE schemaname='public' AND cmd='INSERT' AND with_check='true'");
    expect(r.rows[0].n).toBe(0);
  });
  it('keeps every public form and tracking write working for visitors', async () => {
    for (const [t, row] of [['support_tickets', chat], ['support_tickets', job], ['support_messages', message], ['lounge_bookings', booking], ['muttizettel_submissions', mutti], ['page_visits', visit], ['tracking_event_logs', track], ['u18_forms', u18], ['waitlist', { event_id: id, email: 'synthetic@example.invalid' }]] as const) await insert(t, row);
    await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${id}'`);
    await insert('support_tickets', chat); await insert('page_visits', visit); await insert('tracking_event_logs', track);
  });
  it('stops visitors from setting privileged support ticket fields', async () => {
    for (const extra of [{ priority: 'urgent' }, { status: 'closed' }, { assigned_to: admin }, { order_id: id }, { event_id: id }, { resolved_at: '2026-01-01' }, { source: 'ticket-not-received-form' }, { metadata: { request_type: 'ticket_not_received' } }, { subject: 'x'.repeat(501) }, { customer_email: 'no-address' }, { metadata: { blob: 'x'.repeat(20001) } }]) await denied('support_tickets', { ...chat, ...extra });
  });
  it('stops visitors from writing staff or internal support messages', async () => {
    for (const extra of [{ sender_type: 'admin' }, { is_internal: true }, { content: '' }, { content: 'x'.repeat(10001) }]) await denied('support_messages', { ...message, ...extra });
  });
  it('still lets an admin answer and create urgent tickets', async () => {
    await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${admin}'`);
    await insert('support_messages', { ...message, sender_type: 'admin', is_internal: true });
    await insert('support_tickets', { ...chat, source: 'manual', priority: 'urgent' });
  });
  it('stops visitors from approving their own lounge request', async () => {
    for (const extra of [{ status: 'approved' }, { admin_notes: 'ok' }, { party_size: 0 }, { party_size: 101 }, { customer_name: '  ' }, { message: 'x'.repeat(2001) }]) await denied('lounge_bookings', { ...booking, ...extra });
  });
  it('stops visitors from pre-approving a muttizettel', async () => {
    for (const extra of [{ status: 'approved' }, { notes: 'geprüft' }, { parent_name: 'x'.repeat(101) }]) await denied('muttizettel_submissions', { ...mutti, ...extra });
  });
  it('rejects oversized or pre-closed visit and tracking rows', async () => {
    await denied('page_visits', { ...visit, left_at: '2026-01-01' });
    await denied('page_visits', { ...visit, user_agent: 'x'.repeat(2001) });
    await denied('page_visits', { ...visit, session_id: '' });
    await denied('tracking_event_logs', { ...track, event_data: { blob: 'x'.repeat(20001) } });
    await denied('tracking_event_logs', { ...track, event_name: 'x'.repeat(101) });
  });
  it('enforces the bounded U18 rule once the unconditional one is gone', async () => {
    await denied('u18_forms', { ...u18, parent_name: '   ' });
    await denied('u18_forms', { ...u18, minor_address: 'x'.repeat(501) });
  });
  it('lets visitors and signed-in users submit a U18 form but never read, change or delete one', async () => {
    await insert('u18_forms', u18);
    expect((await db.query('SELECT * FROM u18_forms')).rows).toHaveLength(0);
    expect((await db.query("UPDATE u18_forms SET parent_name='x'")).affectedRows).toBe(0);
    expect((await db.query('DELETE FROM u18_forms')).affectedRows).toBe(0);
    await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${id}'`);
    await insert('u18_forms', u18);
    expect((await db.query('SELECT * FROM u18_forms')).rows).toHaveLength(0);
    await db.exec('RESET ROLE');
    expect((await db.query('SELECT * FROM u18_forms')).rows).toHaveLength(2);
    const p = await db.query<{ n: number }>("SELECT count(*)::int n FROM pg_policies WHERE tablename='u18_forms' AND cmd='INSERT' AND permissive='PERMISSIVE' AND with_check<>'true'");
    expect(p.rows[0].n).toBe(1);
  });
  it('rejects implausible waitlist addresses', async () => {
    for (const email of ['x', 'no-at.example', 'a b@example.invalid', 'x'.repeat(250) + '@example.invalid']) await denied('waitlist', { event_id: id, email });
  });
});
