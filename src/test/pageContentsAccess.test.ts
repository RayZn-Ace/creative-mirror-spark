// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

let db: PGlite;
const admin = '11111111-1111-4111-8111-111111111111';
const user = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE FUNCTION public.has_role(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT $1 = '${admin}'::uuid AND $2 = 'admin'
    $$;
    CREATE TABLE public.page_contents(page_key text PRIMARY KEY, content jsonb);
    GRANT ALL ON public.page_contents TO anon, authenticated;
    ALTER TABLE public.page_contents ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Anyone can view page contents" ON public.page_contents FOR SELECT USING (true);
    CREATE POLICY "Admins can manage page contents" ON public.page_contents FOR ALL TO authenticated
      USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
    INSERT INTO public.page_contents VALUES
      ('faq','{}'), ('datenschutz','{}'), ('impressum','{}'), ('agb','{}'), ('internal-test','{}');
  `);
  await db.exec(readFileSync(new URL('../../drizzle/migrations/0018_restrict_public_page_contents.sql', import.meta.url), 'utf8'));
}, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => { await db.exec('RESET ROLE; RESET request.jwt.claim.sub;'); });

for (const role of ['anon', 'authenticated']) {
  it(`${role} reads exactly the four public pages, not other content`, async () => {
    await db.exec(`SET ROLE ${role}; SET request.jwt.claim.sub='${user}'`);
    const result = await db.query<{ page_key: string }>('SELECT page_key FROM page_contents ORDER BY page_key');
    expect(result.rows.map(r => r.page_key)).toEqual(['agb', 'datenschutz', 'faq', 'impressum']);
    expect((await db.query("SELECT * FROM page_contents WHERE page_key='internal-test'")).rows).toHaveLength(0);
  });
  it(`${role} cannot create, change or delete content`, async () => {
    await db.exec(`SET ROLE ${role}; SET request.jwt.claim.sub='${user}'`);
    await expect(db.exec("INSERT INTO page_contents VALUES ('unauthorized','{}')")).rejects.toThrow(/row-level security/);
    expect((await db.query("UPDATE page_contents SET content='{}' WHERE page_key='faq'")).affectedRows).toBe(0);
    expect((await db.query("DELETE FROM page_contents WHERE page_key='faq'")).affectedRows).toBe(0);
  });
}
it('admin retains read and management access to nonpublic content', async () => {
  await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${admin}'`);
  expect((await db.query('SELECT * FROM page_contents')).rows).toHaveLength(5);
  await db.exec("INSERT INTO page_contents VALUES ('admin-test','{}')");
  expect((await db.query("UPDATE page_contents SET content='{\"edited\":true}' WHERE page_key='admin-test'")).affectedRows).toBe(1);
  expect((await db.query("DELETE FROM page_contents WHERE page_key='admin-test'")).affectedRows).toBe(1);
});
it('leaves no unconditional public read policy', async () => {
  const result = await db.query("SELECT * FROM pg_policies WHERE tablename='page_contents' AND qual='true'");
  expect(result.rows).toHaveLength(0);
});