-- Add a dedicated 'account_deletion' support category so owner deletion
-- requests are filterable in the admin Suport inbox instead of buried in
-- 'other'. The reroute lives in SecuritySection (owner-only, typed-confirm).
-- Three coupled changes:
--   1) widen the category CHECK,
--   2) mirror the value in submit_support_ticket's hard-coded IN list
--      (that list rejects BEFORE the CHECK, so it must move in lockstep),
--   3) drop delete_my_dealership — it was broken (read a nonexistent
--      profiles.role column -> 42703) and is now dead after the reroute.

-- 1) widen the CHECK (superset of the old values -> no existing row fails)
ALTER TABLE public.support_tickets DROP CONSTRAINT support_tickets_category_check;
ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_category_check
  CHECK (category = ANY (ARRAY['bug','question','feature','billing','other','account_deletion']::text[]));

-- 2) mirror the IN list inside the RPC (body identical otherwise)
CREATE OR REPLACE FUNCTION public.submit_support_ticket(p_subject text, p_category text, p_message text, p_attachments jsonb DEFAULT '[]'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_dealership_id uuid;
  v_email text;
  v_name text;
  v_last timestamptz;
  v_remaining int;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Trebuie să fii autentificat.' USING ERRCODE = '42501';
  END IF;

  -- Serialize per-user so concurrent calls can't both pass the cooldown check.
  PERFORM pg_advisory_xact_lock(hashtext('support_ticket:' || v_uid::text));

  SELECT dealership_id, email, full_name
    INTO v_dealership_id, v_email, v_name
  FROM public.profiles WHERE id = v_uid;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Contul nu este asociat unui dealership.' USING ERRCODE = '42501';
  END IF;

  IF coalesce(length(trim(p_subject)), 0) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Subiectul este obligatoriu (max 200 caractere).';
  END IF;
  IF coalesce(length(trim(p_message)), 0) NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'Mesajul este obligatoriu (max 5000 caractere).';
  END IF;
  IF p_category NOT IN ('bug','question','feature','billing','other','account_deletion') THEN
    RAISE EXCEPTION 'Categorie invalidă.';
  END IF;

  -- Attachments must be an array (≤8) and every path must live in THIS dealer's
  -- folder, with an allowed image mime and a sane size. Blocks stored path-injection.
  IF jsonb_typeof(p_attachments) <> 'array' THEN
    RAISE EXCEPTION 'Atașamente invalide.';
  END IF;
  IF jsonb_array_length(p_attachments) > 8 THEN
    RAISE EXCEPTION 'Maxim 8 imagini.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_attachments) e
    WHERE coalesce(e->>'path','') = ''
       OR split_part(e->>'path','/',1) <> v_dealership_id::text
       OR (e->>'mime') NOT IN ('image/jpeg','image/png','image/webp','image/gif','image/avif')
       OR coalesce((e->>'size'), '0') !~ '^[0-9]+$'
       OR (e->>'size')::bigint NOT BETWEEN 1 AND 5242880
  ) THEN
    RAISE EXCEPTION 'Atașament invalid (cale, tip sau dimensiune).';
  END IF;

  -- 30-min per-user cooldown.
  SELECT created_at INTO v_last
  FROM public.support_tickets
  WHERE created_by = v_uid
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_last IS NOT NULL AND v_last > now() - interval '30 minutes' THEN
    v_remaining := ceil(extract(epoch FROM (v_last + interval '30 minutes' - now())) / 60.0);
    RAISE EXCEPTION 'Poți trimite un nou mesaj de suport în % minute.', greatest(v_remaining, 1)
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.support_tickets
    (dealership_id, created_by, created_by_email, created_by_name, subject, category, message, attachments)
  VALUES
    (v_dealership_id, v_uid, v_email, coalesce(v_name, v_email), trim(p_subject), p_category, trim(p_message), p_attachments)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

-- 3) drop the broken, now-caller-less RPC
DROP FUNCTION IF EXISTS public.delete_my_dealership();
