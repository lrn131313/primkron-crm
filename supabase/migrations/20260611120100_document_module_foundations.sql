BEGIN;

-- 1. Annex → parent contract link
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS parent_contract_id UUID NULL
    REFERENCES public.contracts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS contracts_parent_contract_idx
  ON public.contracts (parent_contract_id) WHERE parent_contract_id IS NOT NULL;

-- Duplicate guard: one non-cancelled annex of each type per parent.
CREATE UNIQUE INDEX IF NOT EXISTS contracts_parent_annex_uniq
  ON public.contracts (parent_contract_id, document_type)
  WHERE parent_contract_id IS NOT NULL AND status <> 'cancelled';

-- 2. Dealership legal representative + website (chips: «Reprezentată prin X în calitate de Y», GDPR contact block)
ALTER TABLE public.dealerships
  ADD COLUMN IF NOT EXISTS representative_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS representative_title TEXT NULL,
  ADD COLUMN IF NOT EXISTS website TEXT NULL;

-- 3. Registry reseed: ONLY the 7 default types exist (user decision: "ștergem tot").
DELETE FROM public.document_types;
INSERT INTO public.document_types
  (slug, label, description, category, icon, requires_customer, requires_car, dealership_id, is_active, display_order)
VALUES
  ('oferta',       'Ofertă Autorulat',                                'Ofertă de preț autoturism rulat (specificații + beneficii + preț)', 'vanzare', 'Tag',          true, true,  NULL, true, 10),
  ('cvc_cadru',    'Contract Vânzare-Cumpărare cadru',                'Contract V-C cadru pentru autovehicul rulat (clauze extinse)',      'vanzare', 'FileText',     true, true,  NULL, true, 20),
  ('anexa_spec',   'Anexa 1 — Specificație autoturism',               'Specificație tehnică + dotări, anexă la contractul cadru',          'vanzare', 'FileSpreadsheet', true, true, NULL, true, 30),
  ('gdpr',         'Anexa 2 — Acord prelucrare date (GDPR)',          'Notă de informare + consimțământ GDPR, anexă la contractul cadru',  'vanzare', 'ShieldCheck',  true, false, NULL, true, 40),
  ('pvr',          'Anexa 3 — Proces Verbal Predare-Primire',         'PV predare-primire autoturism (PF/PJ), anexă la contractul cadru',  'vanzare', 'FileCheck2',   true, true,  NULL, true, 50),
  ('cvc_national', 'Contract Înstrăinare-Dobândire (național)',       'Formular oficial de înstrăinare-dobândire mijloc de transport',     'vanzare', 'Landmark',     true, true,  NULL, true, 60),
  ('test_drive',   'Formular Test Drive',                             'Acord și declarație pentru test drive',                             'test_drive', 'Car',       true, true,  NULL, true, 70);

-- 4. Document series for retired types are deleted at wipe time (Task 20), not here.

NOTIFY pgrst, 'reload schema';
COMMIT;
