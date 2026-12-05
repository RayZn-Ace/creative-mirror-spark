-- u18_forms: migration 0016 removed the only PERMISSIVE insert rule; the remaining
-- "Bounded U18 public submissions" rule is RESTRICTIVE and can only narrow, never allow,
-- so every submission was rejected. Add a bounded permissive rule with the same limits.
DROP POLICY IF EXISTS "Public can submit bounded u18 form" ON public.u18_forms;
CREATE POLICY "Public can submit bounded u18 form" ON public.u18_forms
FOR INSERT TO anon, authenticated WITH CHECK (
  length(trim(parent_name)) BETWEEN 1 AND 100
  AND length(trim(minor_name)) BETWEEN 1 AND 100
  AND length(parent_address) BETWEEN 1 AND 500
  AND length(minor_address) BETWEEN 1 AND 500
  AND length(parent_phone) BETWEEN 1 AND 100
  AND length(minor_phone) BETWEEN 1 AND 100
  AND length(email) <= 255
);