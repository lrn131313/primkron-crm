-- O mașină se vinde o dată, cu UN contract — indiferent care dintre cele două
-- tipuri de contract de vânzare e folosit.
--
-- Indexul de pe 4 aug acoperea doar `cvc_cadru`. Un `cvc_national` semnat pe
-- aceeași mașină trecea, iar rapoartele numărau vânzarea de două ori — exact
-- defectul pe care indexul trebuia să-l oprească, doar că pe cealaltă ușă.
--
-- Cele două tipuri sunt alternative, nu etape: dealerul folosește contractul
-- cadru SAU pe cel național pentru o vânzare, niciodată amândouă. Aceeași
-- pereche o folosește `SALES_CONTRACT_TYPES` din `lib/documentTypeGroups`, care
-- e deja sursa unică pentru „ce document ESTE o vânzare".
--
-- Restul documentelor (ofertă, anexă, GDPR, proces-verbal, test drive) nu intră
-- aici: ele însoțesc vânzarea, nu o constituie, și pot fi mai multe pe aceeași
-- mașină în mod legitim.
--
-- Pragul pe `created_at` rămâne: cele 5 mașini cu duplicate sunt intrări vechi
-- și rămân neatinse, cum ai spus.

DROP INDEX IF EXISTS public.contracts_un_cadru_activ_pe_masina;

CREATE UNIQUE INDEX contracts_un_contract_vanzare_pe_masina
  ON public.contracts (car_id)
  WHERE document_type IN ('cvc_cadru', 'cvc_national')
    AND status IN ('signed', 'generated')
    AND deleted_at IS NULL
    AND car_id IS NOT NULL
    AND created_at > TIMESTAMPTZ '2026-08-04 00:00:00+00';

COMMENT ON INDEX public.contracts_un_contract_vanzare_pe_masina IS
  'O mașină = un singur contract de vânzare activ (cadru SAU național). Fără el, aceeași vânzare se număra de două ori în rapoarte. Pragul pe created_at lasă neatinse cele 5 mașini cu duplicate dinainte de 4 aug 2026.';
