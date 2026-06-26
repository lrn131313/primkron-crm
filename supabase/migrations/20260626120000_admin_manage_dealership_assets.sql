-- Admin logo management (slice „Logo branding", b).
--
-- saas_admin can already VIEW/DOWNLOAD any dealership's logo (public bucket URL)
-- and already UPDATE any dealership_settings.logo_url (every dealership_settings
-- RLS policy ends in „… OR is_saas_admin(auth.uid())"). The ONLY missing piece
-- for an admin to REPLACE a dealer's logo from the admin dashboard is WRITE on
-- the storage object itself: the existing dealership_assets policies are all
-- folder-scoped to the user's OWN dealership, so an admin cannot upload to
-- another dealership's `${dealershipId}/logo.ext` path.
--
-- This adds a saas_admin full-manage policy on the public `dealership_assets`
-- bucket. Owner/user policies stay intact (admins get ADDITIONAL access, the
-- policies are OR-ed). is_saas_admin is SECURITY DEFINER, so no recursion.
DROP POLICY IF EXISTS "SaaS admin manage dealership assets" ON storage.objects;
CREATE POLICY "SaaS admin manage dealership assets"
ON storage.objects
FOR ALL
TO authenticated
USING (bucket_id = 'dealership_assets' AND is_saas_admin(auth.uid()))
WITH CHECK (bucket_id = 'dealership_assets' AND is_saas_admin(auth.uid()));
