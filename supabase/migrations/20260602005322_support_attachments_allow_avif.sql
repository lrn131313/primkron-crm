-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Allow image/avif for support attachments: bucket allow-list + the RPC's
-- server-side mime gate must both accept it (defense-in-depth — client checks
-- are not authoritative).
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id = 'support-attachments';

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
  IF p_category NOT IN ('bug','question','feature','billing','other') THEN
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
$function$;;
