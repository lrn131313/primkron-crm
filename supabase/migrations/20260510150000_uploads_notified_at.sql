-- =====================================================================
-- T2.1 — Track when admin emailed the dealer about a processed upload.
--
-- The admin UI ("/administrare/documente") gets a "Notifică dealerul"
-- button on processed rows. Click → calls `notify-template-ready` edge
-- function → sends email via Resend → updates this column.
--
-- The button shows differently based on `notified_at`:
--   * NULL → primary button "Notifică dealerul"
--   * non-NULL → secondary "Trimis pe {date}" + "Trimite din nou"
-- =====================================================================

BEGIN;

ALTER TABLE public.dealership_template_uploads
  ADD COLUMN IF NOT EXISTS notified_at timestamptz;

NOTIFY pgrst, 'reload schema';

COMMIT;
