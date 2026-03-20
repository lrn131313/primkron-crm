-- Fix email integration review issues
-- 1. RLS thread-scoped, 2. Storage UUID cast, 3. message_id per-tenant,
-- 4. Composite FKs, 5. updated_at on emails, 6. GIN index, 7. Comments

BEGIN;

-- ============================================================
-- 1. Tighten RLS on emails + email_attachments (thread-scoped)
-- ============================================================

DROP POLICY IF EXISTS "em_select" ON public.emails;
CREATE POLICY "em_select" ON public.emails FOR SELECT
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND thread_id IN (SELECT id FROM public.email_threads)
  );

DROP POLICY IF EXISTS "eatt_select" ON public.email_attachments;
CREATE POLICY "eatt_select" ON public.email_attachments FOR SELECT
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND email_id IN (SELECT id FROM public.emails)
  );

-- ============================================================
-- 2. Storage policy — cast column to text, not literal
-- ============================================================

DROP POLICY IF EXISTS "email_att_select" ON storage.objects;
CREATE POLICY "email_att_select" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'email-attachments'
    AND (storage.foldername(name))[1] IN (
      SELECT p.dealership_id::text FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "email_att_insert" ON storage.objects;
CREATE POLICY "email_att_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'email-attachments'
    AND (storage.foldername(name))[1] IN (
      SELECT p.dealership_id::text FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- ============================================================
-- 3. message_id UNIQUE should be per-tenant
-- ============================================================

ALTER TABLE public.emails DROP CONSTRAINT IF EXISTS emails_message_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_emails_message_id_dealership
  ON public.emails(message_id, dealership_id) WHERE message_id IS NOT NULL;

-- ============================================================
-- 4. Composite FKs for tenant isolation
-- ============================================================

-- email_thread_user_state → email_threads (thread + dealership)
ALTER TABLE public.email_thread_user_state
  ADD CONSTRAINT fk_etus_thread_dealership
  FOREIGN KEY (thread_id, dealership_id) REFERENCES public.email_threads(id, dealership_id);

-- emails → email_accounts (account must belong to same dealership)
ALTER TABLE public.emails
  ADD CONSTRAINT fk_emails_account_dealership
  FOREIGN KEY (account_id, dealership_id) REFERENCES public.email_accounts(id, dealership_id);

-- email_attachments → emails (email must belong to same dealership)
ALTER TABLE public.emails ADD CONSTRAINT uq_emails_id_dealership UNIQUE(id, dealership_id);
ALTER TABLE public.email_attachments
  ADD CONSTRAINT fk_eatt_email_dealership
  FOREIGN KEY (email_id, dealership_id) REFERENCES public.emails(id, dealership_id);

-- ============================================================
-- 5. Add updated_at to emails table
-- ============================================================

ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE TRIGGER trg_emails_updated_at
  BEFORE UPDATE ON public.emails
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- 6. GIN index on to_addresses for search
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_emails_to_addresses ON public.emails USING GIN (to_addresses);

-- ============================================================
-- 7. Comments: INSERT/UPDATE is service-role only
-- ============================================================

COMMENT ON TABLE public.emails IS 'INSERT/UPDATE via service-role Edge Function only (email-gateway)';
COMMENT ON TABLE public.email_threads IS 'INSERT/UPDATE via service-role Edge Function only (email-gateway)';
COMMENT ON TABLE public.email_attachments IS 'INSERT/UPDATE via service-role Edge Function only (email-gateway)';

COMMIT;
