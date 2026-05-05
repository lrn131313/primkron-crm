-- =====================================================================
-- D-U6 Slice 6 — `/setari/documente` MVP — per-dealership document
-- template storage.
--
-- Architecture:
--   - One active template row per `(dealership_id, document_type)`.
--   - `body_json` mirrors the contract editor schema so the same Tiptap
--     extensions work transparently (chip variables, frozenText, etc.).
--   - Resolver (Slice 6 follow-up): when creating a new contract, look
--     up the dealer's active template for that document_type. If none,
--     fall back to the built-in `PLACEHOLDER_TEMPLATE` from the
--     application code.
--   - History via `is_active=false` rows is supported by the partial
--     unique index but not surfaced in the UI yet (would be the natural
--     home of a "Versionare șabloane" feature).
--
-- Tenant gates: every read/write goes through RLS scoped to the user's
-- profiles.dealership_id (INV-54). saas_admin can see all rows for
-- support purposes.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.dealership_document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  body_json JSONB,
  body_html TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- One active template per (dealership, type). Inactive rows are allowed
-- (future: history / rollback).
CREATE UNIQUE INDEX IF NOT EXISTS dealership_document_templates_active_uniq
  ON public.dealership_document_templates (dealership_id, document_type)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS dealership_document_templates_dealership_idx
  ON public.dealership_document_templates (dealership_id, is_active);

-- updated_at touch trigger (uses the project-wide helper).
CREATE TRIGGER update_dealership_document_templates_updated_at
  BEFORE UPDATE ON public.dealership_document_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- bump_version trigger — same pattern as contracts. Increments version
-- on every UPDATE so optimistic-lock concurrency works in the editor.
CREATE OR REPLACE FUNCTION public.bump_dealership_template_version()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  IF NEW.version = OLD.version THEN
    NEW.version := OLD.version + 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER bump_dealership_document_templates_version
  BEFORE UPDATE ON public.dealership_document_templates
  FOR EACH ROW EXECUTE FUNCTION public.bump_dealership_template_version();

-- ── RLS ──────────────────────────────────────────────────────────────
ALTER TABLE public.dealership_document_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dealership_document_templates_select" ON public.dealership_document_templates;
CREATE POLICY "dealership_document_templates_select"
  ON public.dealership_document_templates FOR SELECT
  TO authenticated
  USING (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS "dealership_document_templates_insert" ON public.dealership_document_templates;
CREATE POLICY "dealership_document_templates_insert"
  ON public.dealership_document_templates FOR INSERT
  TO authenticated
  WITH CHECK (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS "dealership_document_templates_update" ON public.dealership_document_templates;
CREATE POLICY "dealership_document_templates_update"
  ON public.dealership_document_templates FOR UPDATE
  TO authenticated
  USING (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  )
  WITH CHECK (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS "dealership_document_templates_delete" ON public.dealership_document_templates;
CREATE POLICY "dealership_document_templates_delete"
  ON public.dealership_document_templates FOR DELETE
  TO authenticated
  USING (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
