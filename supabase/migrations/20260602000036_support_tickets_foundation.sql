-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Support/Ajutor module — table + RLS + storage bucket + submit/status RPCs.
-- Built to the reviewed spec (docs/superpowers/specs/2026-06-02-support-module-design.md).

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  -- nullable: ON DELETE SET NULL keeps ticket history when a user is removed;
  -- created_by_email is the durable snapshot for admin display.
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email text NOT NULL,
  created_by_name text,
  subject text NOT NULL,
  category text NOT NULL CHECK (category IN ('bug','question','feature','billing','other')),
  message text NOT NULL,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','resolved','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS support_tickets_dealership_idx ON public.support_tickets (dealership_id);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets (status);
CREATE INDEX IF NOT EXISTS support_tickets_created_idx ON public.support_tickets (created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_user_created_idx ON public.support_tickets (created_by, created_at DESC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- SELECT: a user sees only their OWN tickets; saas_admin sees all. (Per-user, not
-- per-dealership — colleagues must not read each other's support messages.)
CREATE POLICY support_select_own_or_admin ON public.support_tickets
  FOR SELECT
  USING (created_by = (SELECT auth.uid()) OR public.is_saas_admin((SELECT auth.uid())));

-- UPDATE: saas_admin only (status triage). Dealers never UPDATE. Defense-in-depth;
-- the actual change goes through admin_set_support_status (SECURITY DEFINER).
CREATE POLICY support_update_admin ON public.support_tickets
  FOR UPDATE
  USING (public.is_saas_admin((SELECT auth.uid())))
  WITH CHECK (public.is_saas_admin((SELECT auth.uid())));

-- No INSERT policy: submissions go through submit_support_ticket() only, so
-- identity + cooldown + path validation cannot be bypassed.
-- No DELETE policy: tickets are retained; dealership CASCADE handles teardown.

-- Touch trigger: updated_at + resolved_at stamp/clear on status transitions.
CREATE OR REPLACE FUNCTION public.support_tickets_touch()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'resolved' AND OLD.status IS DISTINCT FROM 'resolved' THEN
    NEW.resolved_at := now();
  ELSIF OLD.status = 'resolved' AND NEW.status <> 'resolved' THEN
    NEW.resolved_at := NULL;  -- reopened
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS support_tickets_touch_trg ON public.support_tickets;
CREATE TRIGGER support_tickets_touch_trg
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.support_tickets_touch();

-- ── Private storage bucket for image attachments ────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('support-attachments','support-attachments', false, 5242880,
        ARRAY['image/jpeg','image/png','image/webp','image/gif'])
ON CONFLICT (id) DO NOTHING;

-- SELECT: own dealership folder OR saas_admin (the OR leg is NULL-tolerant — keep it).
CREATE POLICY "support attach select own or admin" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'support-attachments'
    AND (
      (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
      OR public.is_saas_admin(auth.uid())
    )
  );

-- INSERT: only into the caller's own dealership folder.
CREATE POLICY "support attach insert own" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'support-attachments'
    AND (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );

-- DELETE: uploader only (used by the orphan-cleanup-on-error path).
CREATE POLICY "support attach delete uploader" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'support-attachments'
    AND auth.uid() = owner
    AND (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );

-- ── submit_support_ticket: identity-stamped, path-validated, cooldown-guarded ──
CREATE OR REPLACE FUNCTION public.submit_support_ticket(
  p_subject text,
  p_category text,
  p_message text,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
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
       OR (e->>'mime') NOT IN ('image/jpeg','image/png','image/webp','image/gif')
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
$$;

REVOKE EXECUTE ON FUNCTION public.submit_support_ticket(text, text, text, jsonb) FROM public;
REVOKE EXECUTE ON FUNCTION public.submit_support_ticket(text, text, text, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.submit_support_ticket(text, text, text, jsonb) TO authenticated;

-- ── admin_set_support_status: saas_admin-only status triage ──────────────────
CREATE OR REPLACE FUNCTION public.admin_set_support_status(p_ticket_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT (SELECT public.is_saas_admin((SELECT auth.uid()))) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('new','in_progress','resolved','closed') THEN
    RAISE EXCEPTION 'Status invalid.';
  END IF;
  UPDATE public.support_tickets SET status = p_status WHERE id = p_ticket_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tichetul nu există.';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_set_support_status(uuid, text) FROM public;
REVOKE EXECUTE ON FUNCTION public.admin_set_support_status(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_set_support_status(uuid, text) TO authenticated;;
