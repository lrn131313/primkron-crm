-- Conturi bancare multiple pentru dealership — FAZA 1 (aditivă).
--
-- De ce: subsolul fiecărui document tipărește contul bancar al dealerului, iar
-- documentele partenerului au DOUĂ conturi pe rând („Cont BT: RO61… • Cont
-- Raiffeisen: RO86…"). Azi `dealerships` ține un singur cont, în trei coloane
-- plate fără nicio constrângere (`iban`, `bank_name`, `bank_branch`, adăugate în
-- 20260208020000_add_document_template_fields.sql).
--
-- De ce COLOANĂ, nu tabel copil `dealership_bank_accounts`:
--   • RLS. Coloana moștenește politicile deja verificate pe `dealerships` —
--     SELECT pe tenantul propriu sau saas_admin, UPDATE doar de către owner
--     (`is_dealership_owner`). Exact controlul „doar patronul schimbă IBAN-ul",
--     fără să-l rescriem în 4 politici noi.
--   • `admin_dealer_detail` compune răspunsul cu `to_jsonb(d.*)`, deci ia
--     automat orice coloană nouă. Cu tabel copil, RPC-ul ar fi trebuit rescris.
--   • UPDATE-ul din onboarding rămâne UN SINGUR statement atomic (scrie banca și
--     reprezentantul împreună, iar poarta de finalizare le cere pe amândouă).
--   • „Exact un cont principal" nu mai e o regulă de ținut: într-un array
--     ORDONAT principalul e `[0]`. Fără flag `is_primary`, deci fără index unic
--     parțial și fără triggerele de promovare pe care le-ar cere un tabel.
--     ⚠️ Din acest motiv NU adăuga `is_primary` în elemente — ar reintroduce
--     fix ambiguitatea pe care ordinea o elimină.
--
-- Ce se pierde onest față de un tabel: `UNIQUE (dealership_id, iban)` nu e
-- exprimabil într-un CHECK (ar cere subinterogare), deci deduplicarea rămâne în
-- formular; și nu se poate lega `invoices` printr-un FK — dar facturile deja
-- fotografiază IBAN-ul ca TEXT, deci FK-ul n-are cui folosi.
-- Migrarea inversă, dacă vreodată apare nevoia (selecție per factură cu
-- integritate referențială, raportare cross-tenant), e un singur
-- `INSERT … SELECT jsonb_array_elements(bank_accounts)`.
--
-- Faza 2 mută scrierile și cititorii, felie cu felie; faza 3 șterge cele trei
-- coloane vechi. Până atunci coloanele rămân intacte și servesc toți cei ~12
-- consumatori actuali — nimic nu se rupe la aplicarea acestei migrări.

ALTER TABLE public.dealerships
  ADD COLUMN bank_accounts jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.dealerships.bank_accounts IS
  'Conturi bancare, în ordinea de tipărire. Elementul [0] este contul principal '
  '(cel folosit pe facturi, în e-Factura și în preambulul contractului cadru); '
  'subsolul documentelor le listează pe toate. Formă: '
  '{"iban": "RO49…", "bank_name": "Banca Transilvania", "bank_branch": null, '
  '"currency": "RON"}. IBAN stocat NORMALIZAT (majuscule, fără spații) — '
  'formatarea în grupe de 4 se face la afișare.';

-- Constrângerea de formă. Predicatele jsonpath sunt operatori imuabili (nu
-- subinterogări), deci sunt legale într-un CHECK — verificat pe o tabelă de
-- probă înainte de a scrie migrarea asta.
--
-- `@?` cu un filtru NEGAT înseamnă „există un element care ÎNCALCĂ regula";
-- înfășurat în NOT: „niciun element nu o încalcă". Un array gol trece — e chiar
-- starea inițială a tuturor rândurilor.
--
-- Regexul de IBAN e deliberat mai LARG decât cel din formular
-- (`^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$`): la nivel de bază garantăm doar plicul ISO
-- 13616 — două litere de țară, două cifre de control, fără spații. Regula
-- românească strictă stă în aplicație, unde poate fi relaxată pentru un cont
-- extern fără o migrare.
ALTER TABLE public.dealerships
  ADD CONSTRAINT dealerships_bank_accounts_shape CHECK (
    jsonb_typeof(bank_accounts) = 'array'
    AND jsonb_array_length(bank_accounts) <= 5
    AND NOT (
      bank_accounts @? '$[*] ? (!(
        @.iban.type() == "string"
        && @.iban like_regex "^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$"
        && @.bank_name.type() == "string"
        && @.bank_name like_regex "\\S"
      ))'
    )
  );

-- Backfill: contul existent devine primul din listă. Filtrul pe `bank_name` e
-- obligatoriu — CHECK-ul cere un nume de bancă nevid, iar un rând cu IBAN dar
-- fără bancă ar face UPDATE-ul să eșueze. (În baza asta nu există niciunul, dar
-- fixtures-urile QA pot diferi.)
UPDATE public.dealerships
SET bank_accounts = jsonb_build_array(
      jsonb_build_object(
        'iban',        upper(replace(btrim(iban), ' ', '')),
        'bank_name',   btrim(bank_name),
        'bank_branch', NULLIF(btrim(coalesce(bank_branch, '')), ''),
        'currency',    'RON'
      )
    )
WHERE iban IS NOT NULL AND btrim(iban) <> ''
  AND bank_name IS NOT NULL AND btrim(bank_name) <> '';
