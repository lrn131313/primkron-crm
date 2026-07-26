-- Conturi bancare multiple — FAZA 3: ștergerea coloanelor plate.
--
-- `iban`, `bank_name`, `bank_branch` au fost adăugate în
-- 20260208020000_add_document_template_fields.sql și înlocuite de coloana
-- `bank_accounts` în 20260726080912. Din faza 2, formularele au scris ambele
-- forme, ca cititorii nemutați să continue să funcționeze. Acum toți citesc
-- lista, deci coloanele nu mai au niciun consumator.
--
-- Cine a fost mutat, pe rând: subsolul documentelor (ambele exemplare),
-- chip-urile `dealership.iban/bank_name/bank_branch` din preambulul contractului
-- cadru, snapshot-ul de furnizor de pe facturi, rezerva din e-Factura, cele două
-- porți ale onboarding-ului, ecranele din Setări și din panoul de admin.
--
-- Verificat înainte, pe baza live, că ștergerea NU e distructivă:
--   · funcții SQL care ating coloanele: 0 (`pg_get_functiondef` peste `public`)
--   · view-uri / indecși / constrângeri / politici / triggere dependente: 0
--     (`pg_depend` filtrat pe cele trei `attnum`-uri)
--   · edge functions, specs Playwright, scripturi de seed: 0 referințe
--   · `admin_dealer_detail` compune cu `to_jsonb(d.*)`, deci pierde automat
--     cheile — nu are nevoie de rescriere.
--
-- ⚠️ Gardă. Un DROP nu se poate întoarce, iar migrarea asta va rula și pe alte
-- baze decât cea pe care am verificat-o. Dacă undeva a rămas un rând cu IBAN în
-- coloana veche și cu lista goală, ne oprim ZGOMOTOS în loc să-i ștergem contul.
DO $$
DECLARE
  pierdute integer;
BEGIN
  SELECT count(*) INTO pierdute
  FROM public.dealerships
  WHERE iban IS NOT NULL
    AND btrim(iban) <> ''
    AND jsonb_array_length(bank_accounts) = 0;

  IF pierdute > 0 THEN
    RAISE EXCEPTION
      'Oprit: % dealership(uri) au IBAN doar în coloana veche. Rulează întâi backfill-ul din 20260726080912, altfel contul lor se pierde.',
      pierdute;
  END IF;
END $$;

ALTER TABLE public.dealerships
  DROP COLUMN iban,
  DROP COLUMN bank_name,
  DROP COLUMN bank_branch;
