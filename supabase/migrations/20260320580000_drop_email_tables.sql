-- =============================================================================
-- Drop all email integration tables, functions, columns, and storage
-- =============================================================================

-- 1. Drop storage bucket policies and bucket
DELETE FROM storage.objects WHERE bucket_id = 'email-attachments';
DELETE FROM storage.buckets WHERE id = 'email-attachments';

-- 2. Drop triggers
DROP TRIGGER IF EXISTS trg_email_accounts_updated_at ON public.email_accounts;
DROP TRIGGER IF EXISTS trg_email_threads_updated_at ON public.email_threads;
DROP TRIGGER IF EXISTS trg_email_templates_updated_at ON public.email_templates;
DROP TRIGGER IF EXISTS trg_emails_updated_at ON public.emails;

-- 3. Drop functions
DROP FUNCTION IF EXISTS public.search_emails(TEXT, UUID);
DROP FUNCTION IF EXISTS public.get_pending_hydration_emails();
DROP FUNCTION IF EXISTS public.check_email_handle_available(TEXT);
DROP FUNCTION IF EXISTS public.get_email_unread_count();

-- 4. Drop tables (order matters for FK constraints)
DROP TABLE IF EXISTS public.email_suppression_list CASCADE;
DROP TABLE IF EXISTS public.email_webhook_events CASCADE;
DROP TABLE IF EXISTS public.email_attachments CASCADE;
DROP TABLE IF EXISTS public.emails CASCADE;
DROP TABLE IF EXISTS public.email_thread_user_state CASCADE;
DROP TABLE IF EXISTS public.email_threads CASCADE;
DROP TABLE IF EXISTS public.email_templates CASCADE;
DROP TABLE IF EXISTS public.email_accounts CASCADE;

-- 5. Drop columns from profiles
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS email_signature,
  DROP COLUMN IF EXISTS email_auto_reply_enabled,
  DROP COLUMN IF EXISTS email_auto_reply_message,
  DROP COLUMN IF EXISTS email_auto_reply_start,
  DROP COLUMN IF EXISTS email_auto_reply_end;

-- 6. Drop columns from dealership_settings
DROP INDEX IF EXISTS idx_dealership_settings_email_handle;

ALTER TABLE public.dealership_settings
  DROP COLUMN IF EXISTS email_provider,
  DROP COLUMN IF EXISTS email_handle,
  DROP COLUMN IF EXISTS email_provider_locked,
  DROP COLUMN IF EXISTS email_activated_at,
  DROP COLUMN IF EXISTS email_signature,
  DROP COLUMN IF EXISTS email_footer,
  DROP COLUMN IF EXISTS email_open_tracking,
  DROP COLUMN IF EXISTS email_click_tracking,
  DROP COLUMN IF EXISTS send_delay_seconds;
