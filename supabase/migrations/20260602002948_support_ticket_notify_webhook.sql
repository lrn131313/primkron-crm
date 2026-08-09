-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- AFTER INSERT webhook on support_tickets → notify-support-ticket edge fn.
-- Reuses the SAME x-webhook-secret header already configured on the
-- notify_template_upload_webhook trigger (validated by the edge fn against
-- the project-wide WEBHOOK_SECRET function secret). We copy the header
-- server-side from the existing trigger's args so the secret is never
-- written into this migration text. tgargs is a NUL-separated bytea; we
-- render it with encode(...,'escape') (NULs become the literal \000) then
-- split — convert_from() would reject the embedded NUL terminators.
DO $$
DECLARE
  v_args text[];
  v_headers text;
BEGIN
  SELECT string_to_array(encode(t.tgargs, 'escape'), E'\\000')
    INTO v_args
  FROM pg_trigger t
  WHERE t.tgname = 'notify_template_upload_webhook'
    AND t.tgrelid = 'public.dealership_template_uploads'::regclass;

  IF v_args IS NULL THEN
    RAISE EXCEPTION 'source trigger notify_template_upload_webhook not found — cannot copy webhook secret header';
  END IF;

  v_headers := v_args[3];  -- the headers JSON (Content-Type + x-webhook-secret)

  IF v_headers IS NULL OR v_headers NOT LIKE '%x-webhook-secret%' THEN
    RAISE EXCEPTION 'could not extract x-webhook-secret header from source trigger (got: %)', left(v_headers, 40);
  END IF;

  DROP TRIGGER IF EXISTS notify_support_ticket_webhook ON public.support_tickets;

  EXECUTE format(
    'CREATE TRIGGER notify_support_ticket_webhook
       AFTER INSERT ON public.support_tickets
       FOR EACH ROW
       EXECUTE FUNCTION supabase_functions.http_request(%L, %L, %L, %L, %L)',
    'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/notify-support-ticket',
    'POST',
    v_headers,
    '{}',
    '5000'
  );
END $$;;
