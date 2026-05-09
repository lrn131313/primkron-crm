-- =====================================================================
-- T1.3 — Document types registry.
--
-- Until now, the 9 contract document types were a closed string union in
-- `useContracts.ts` (CONTRACT_TYPES). To onboard dealers who need custom
-- document types (anexă comodat, contract leasing intern, etc.) without
-- a code release, we promote the registry to a DB table.
--
-- Scoping:
--   * `dealership_id IS NULL` → global type (visible + usable by every
--     dealership). The 9 baseline types backfill as globals.
--   * `dealership_id IS NOT NULL` → custom type for that specific dealer
--     only (other dealers can't see/use it).
--
-- Slug uniqueness:
--   * Globals: slug must be unique across all globals.
--   * Per-dealer: (slug, dealership_id) must be unique — but two dealers
--     CAN both have `anexa_speciala` independently.
--   * NULL-safe via partial indexes.
--
-- Mutations: saas_admin only (INSERT/UPDATE/DELETE) — dealers can't add
-- their own types directly. They request via the intray; admin creates
-- the type when transcribing.
--
-- The static `CONTRACT_TYPES` map in `useContracts.ts` stays as a
-- compile-time fallback for the 9 globals (keeps narrow `ContractType`
-- union for type-safety). The new `document_types` table provides the
-- dynamic overlay for surfaces that list "all types currently available
-- in this dealership" (intray dropdown, type selector, templates list).
-- =====================================================================

BEGIN;

-- 1. Table -----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.document_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL CHECK (slug ~ '^[a-z][a-z0-9_]{0,49}$'),
  label text NOT NULL CHECK (length(trim(label)) > 0),
  description text,
  category text CHECK (category IS NULL OR category IN ('vanzare', 'fiscal', 'test_drive', 'altele')),
  icon text,                              -- lucide icon name (string, resolved client-side)
  requires_customer boolean NOT NULL DEFAULT true,
  requires_car boolean NOT NULL DEFAULT true,
  dealership_id uuid REFERENCES public.dealerships(id) ON DELETE CASCADE,  -- NULL = global
  is_active boolean NOT NULL DEFAULT true,
  display_order int NOT NULL DEFAULT 1000,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Composite uniqueness: same slug allowed across dealers (per-dealer custom)
-- but each (slug, dealership_id) must be unique. NULL-safe via partial indexes.
CREATE UNIQUE INDEX IF NOT EXISTS ux_document_types_global_slug
  ON public.document_types(slug)
  WHERE dealership_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_document_types_dealer_slug
  ON public.document_types(slug, dealership_id)
  WHERE dealership_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_types_dealer
  ON public.document_types(dealership_id)
  WHERE dealership_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_types_active
  ON public.document_types(is_active, display_order)
  WHERE is_active = true;

-- updated_at trigger -----------------------------------------------------

DROP TRIGGER IF EXISTS update_document_types_updated_at ON public.document_types;
CREATE TRIGGER update_document_types_updated_at
  BEFORE UPDATE ON public.document_types
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. RLS -----------------------------------------------------------------

ALTER TABLE public.document_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "document_types_select" ON public.document_types;
CREATE POLICY "document_types_select"
  ON public.document_types FOR SELECT
  TO authenticated
  USING (
    dealership_id IS NULL
    OR dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

-- saas_admin owns mutations. Dealers cannot add their own types directly
-- — they request via the intray, admin transcribes + creates the type.
DROP POLICY IF EXISTS "document_types_admin_write" ON public.document_types;
CREATE POLICY "document_types_admin_write"
  ON public.document_types FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'));

-- 3. Backfill the 9 baseline globals ------------------------------------
-- Order + labels mirror the static `CONTRACT_TYPES` map in
-- `src/hooks/useContracts.ts:102-175` so existing consumers' display
-- order matches.

INSERT INTO public.document_types
  (slug, label, description, category, icon, requires_customer, requires_car, display_order, dealership_id)
VALUES
  ('cvcs', 'Contract Vânzare-Cumpărare Standard', 'Contract standard pentru vânzare națională PF/PJ', 'vanzare', 'FileText', true, true, 10, NULL),
  ('test_drive', 'Formular Test-Drive', 'Autorizare pentru test-drive', 'test_drive', 'Car', true, true, 20, NULL),
  ('cvc_cadru', 'Contract Cadru (PJ)', 'Contract cadru PJ-PF sau PJ-PJ', 'vanzare', 'Building2', true, true, 30, NULL),
  ('oferta', 'Ofertă Auto Rulat', 'Ofertă de preț pentru vehicul', 'vanzare', 'Tag', true, true, 40, NULL),
  ('anexa_spec', 'ANEXA 1 - Specificație Tehnică', 'Specificații tehnice și dotări', 'vanzare', 'FileSpreadsheet', true, true, 50, NULL),
  ('ditl_inreg', 'Luare în Evidență DITL', 'Formular înregistrare fiscală', 'fiscal', 'FileCheck', true, true, 60, NULL),
  ('ditl_scot', 'Scoatere din Evidență Fiscală', 'Formular radiere fiscală', 'fiscal', 'FileX', true, true, 70, NULL),
  ('atestare', 'Cerere Atestare Fiscală', 'Cerere certificat fiscal', 'fiscal', 'FileQuestion', false, true, 80, NULL),
  ('pvr', 'Proces Verbal Predare-Primire', 'PVR predare-primire vehicul', 'vanzare', 'FileCheck2', true, true, 90, NULL)
ON CONFLICT DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
