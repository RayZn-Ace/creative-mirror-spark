-- Replace "WITH CHECK (true)" public insert rules with bounded write-only rules.
-- Public forms, guest checkout side flows and tracking keep working; privileged
-- fields (status, priority, assignment, admin notes, sender type) stay server/admin-only.

-- support_tickets: one bounded public rule; the missing-ticket path stays server-only.
DROP POLICY IF EXISTS "Anyone can create support tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Missing ticket requests require validated server path" ON public.support_tickets;
CREATE POLICY "Public can submit bounded support requests" ON public.support_tickets
FOR INSERT TO anon, authenticated WITH CHECK (
  status = 'open'::public.support_status
  AND priority = 'normal'::public.support_priority
  AND assigned_to IS NULL AND resolved_at IS NULL
  AND order_id IS NULL AND event_id IS NULL
  AND length(subject) <= 500
  AND length(customer_email) <= 255 AND customer_email LIKE '%@%'
  AND (customer_name IS NULL OR length(customer_name) <= 200)
  AND (source IS NULL OR length(source) <= 50)
  AND source IS DISTINCT FROM 'ticket-not-received-form'
  AND (metadata ->> 'request_type') IS DISTINCT FROM 'ticket_not_received'
  AND (metadata IS NULL OR length(metadata::text) <= 20000)
);

-- support_messages: visitors can only write customer messages, never staff/internal ones.
DROP POLICY IF EXISTS "Anyone can insert support messages" ON public.support_messages;
CREATE POLICY "Public can add bounded customer messages" ON public.support_messages
FOR INSERT TO anon, authenticated WITH CHECK (
  sender_type = 'customer'
  AND COALESCE(is_internal, false) = false
  AND length(content) BETWEEN 1 AND 10000
  AND (sender_name IS NULL OR length(sender_name) <= 200)
  AND (sender_email IS NULL OR length(sender_email) <= 255)
  AND (attachments IS NULL OR length(attachments::text) <= 20000)
);

-- lounge_bookings: requests always start pending and without admin notes.
DROP POLICY IF EXISTS "Anyone can create lounge bookings" ON public.lounge_bookings;
CREATE POLICY "Public can submit bounded lounge requests" ON public.lounge_bookings
FOR INSERT TO anon, authenticated WITH CHECK (
  status = 'pending'
  AND admin_notes IS NULL
  AND length(btrim(customer_name)) BETWEEN 1 AND 200
  AND length(customer_email) <= 255 AND customer_email LIKE '%@%'
  AND (customer_phone IS NULL OR length(customer_phone) <= 50)
  AND (party_size IS NULL OR party_size BETWEEN 1 AND 100)
  AND (message IS NULL OR length(message) <= 2000)
);

-- muttizettel_submissions (legacy form table): pending only, no admin notes, bounded text.
DROP POLICY IF EXISTS "Anyone can insert muttizettel submissions" ON public.muttizettel_submissions;
CREATE POLICY "Public can submit bounded muttizettel" ON public.muttizettel_submissions
FOR INSERT TO anon, authenticated WITH CHECK (
  status = 'pending'
  AND notes IS NULL
  AND length(btrim(parent_name)) BETWEEN 1 AND 100
  AND length(btrim(child_name)) BETWEEN 1 AND 100
  AND length(parent_phone) BETWEEN 1 AND 100
  AND (parent_email IS NULL OR length(parent_email) <= 255)
  AND (event_name IS NULL OR length(event_name) <= 300)
  AND (parent_address IS NULL OR length(parent_address) <= 500)
  AND (child_address IS NULL OR length(child_address) <= 500)
  AND (parent_zip IS NULL OR length(parent_zip) <= 20)
  AND (child_zip IS NULL OR length(child_zip) <= 20)
  AND (parent_city IS NULL OR length(parent_city) <= 100)
  AND (child_city IS NULL OR length(child_city) <= 100)
  AND (parent_country IS NULL OR length(parent_country) <= 100)
  AND (child_phone IS NULL OR length(child_phone) <= 100)
  AND (companion_name IS NULL OR length(companion_name) <= 100)
  AND (companion_phone IS NULL OR length(companion_phone) <= 100)
);

-- page_visits: same fields the visitor tracker sends, with size limits.
DROP POLICY IF EXISTS "Anyone can insert page visits" ON public.page_visits;
CREATE POLICY "Public can log bounded page visits" ON public.page_visits
FOR INSERT TO anon, authenticated WITH CHECK (
  left_at IS NULL
  AND length(session_id) BETWEEN 1 AND 100
  AND (page_url IS NULL OR length(page_url) <= 8000)
  AND (referrer IS NULL OR length(referrer) <= 8000)
  AND (referrer_source IS NULL OR length(referrer_source) <= 50)
  AND (user_agent IS NULL OR length(user_agent) <= 2000)
);

-- tracking_event_logs: unchanged event names/parameters, only size limits.
DROP POLICY IF EXISTS "Anyone can insert event logs" ON public.tracking_event_logs;
CREATE POLICY "Public can log bounded tracking events" ON public.tracking_event_logs
FOR INSERT TO anon, authenticated WITH CHECK (
  length(provider) BETWEEN 1 AND 50
  AND length(event_name) BETWEEN 1 AND 100
  AND (page_url IS NULL OR length(page_url) <= 8000)
  AND (event_data IS NULL OR length(event_data::text) <= 20000)
);

-- u18_forms: the existing "Bounded U18 public submissions" rule (plus the validation trigger)
-- is the public write path; the unconditional rule made it ineffective.
DROP POLICY IF EXISTS "Anyone can submit u18 form" ON public.u18_forms;

-- waitlist: a plausible e-mail address of limited length.
DROP POLICY IF EXISTS "Anyone can insert waitlist" ON public.waitlist;
CREATE POLICY "Public can join waitlist with bounded email" ON public.waitlist
FOR INSERT TO anon, authenticated WITH CHECK (
  length(email) BETWEEN 5 AND 255
  AND email LIKE '_%@_%._%'
  AND email !~ '\s'
);