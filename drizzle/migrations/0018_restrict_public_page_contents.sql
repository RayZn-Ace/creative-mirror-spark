DROP POLICY "Anyone can view page contents" ON public.page_contents;
DROP POLICY "Admins can manage page contents" ON public.page_contents;
CREATE POLICY "Public website page contents" ON public.page_contents FOR SELECT TO anon USING (page_key IN ('faq', 'datenschutz', 'impressum', 'agb'));
CREATE POLICY "Authenticated website or admin page contents" ON public.page_contents FOR SELECT TO authenticated USING (page_key IN ('faq', 'datenschutz', 'impressum', 'agb') OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can insert page contents" ON public.page_contents FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can update page contents" ON public.page_contents FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can delete page contents" ON public.page_contents FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));